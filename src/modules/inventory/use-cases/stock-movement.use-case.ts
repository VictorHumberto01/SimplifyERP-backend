import { BadRequestError } from "@/core/errors/bad-request.error";
import { inject, injectable } from "tsyringe";
import { IInventoryContext, IStockEntryDto } from "../dtos/inventory.dto";
import { StockMovementType } from "../entities/stock-movement";
import { IProductRepository } from "../repositories/product-repository";
import { SaveProductUseCase } from "./save-product.use-case";

const MAX_MOVEMENT = 1_000_000;

export interface ISoldItem {
  productId: string;
  quantity: number;
  /** Preço unitário praticado na venda (curva ABC, margem). */
  unitPriceCents?: number | null;
}

const OUTGOING: StockMovementType[] = [StockMovementType.LOSS, StockMovementType.INTERNAL_USE];

/** Entradas e acertos manuais de estoque, e a baixa automática das vendas. */
@injectable()
export class StockMovementUseCase {
  constructor(
    @inject("productRepository") private readonly products: IProductRepository,
    @inject(SaveProductUseCase) private readonly productQueries: SaveProductUseCase,
  ) {}

  async register(context: IInventoryContext, productId: string, data: IStockEntryDto, createdById: string | null) {
    const product = await this.productQueries.get(context, productId);
    if (!product.trackStock) throw new BadRequestError("Este produto não controla estoque.");
    if (!Number.isInteger(data.quantity) || data.quantity === 0 || Math.abs(data.quantity) > MAX_MOVEMENT) {
      throw new BadRequestError("Informe uma quantidade inteira diferente de zero.");
    }
    const type = StockMovementType[data.type];
    const isOutgoing = OUTGOING.includes(type);
    if ((type === StockMovementType.IN || isOutgoing) && data.quantity < 0) {
      throw new BadRequestError("Informe a quantidade positiva.");
    }
    if (type !== StockMovementType.IN && !data.reason?.trim()) {
      throw new BadRequestError("Informe o motivo (ex.: contagem, avaria, uso na cozinha).");
    }

    const movement = await this.products.applyMovement(product.id, {
      type,
      quantity: isOutgoing ? -data.quantity : data.quantity,
      // Saídas e acertos valem pelo custo médio do momento (perdas entram no custo do período).
      unitCostCents: product.costCents,
      reason: data.reason?.trim() || null,
      createdById,
    });
    return { product: await this.productQueries.get(context, productId), movement };
  }

  /**
   * Baixa do estoque quando uma venda do PDV é finalizada. Idempotente por venda:
   * o mesmo evento entregue duas vezes não baixa em dobro. Vender sem saldo é
   * permitido (o saldo fica negativo e aparece como alerta), como na maioria dos
   * PDVs — travar o caixa por divergência de estoque é pior para o negócio.
   */
  async consumeForSale(context: IInventoryContext, saleId: string, items: ISoldItem[]) {
    // Agrupa por produto (a mesma venda pode ter o produto em mais de uma linha).
    const grouped = new Map<string, { quantity: number; revenueCents: number }>();
    for (const item of items) {
      const entry = grouped.get(item.productId) ?? { quantity: 0, revenueCents: 0 };
      entry.quantity += item.quantity;
      entry.revenueCents += item.quantity * (item.unitPriceCents ?? 0);
      grouped.set(item.productId, entry);
    }

    for (const [productId, { quantity, revenueCents }] of grouped) {
      const product = await this.products.getById(productId);
      if (!product || product.establishmentId !== context.establishmentId) continue;
      if (await this.products.hasMovement(productId, StockMovementType.SALE, saleId)) continue;
      // Produto sem controle de saldo também registra a venda (o saldo dele não é
      // exibido), para entrar no CMV, na curva ABC e na margem.
      await this.products.applyMovement(productId, {
        type: StockMovementType.SALE,
        quantity: -quantity,
        unitCostCents: product.costCents,
        unitPriceCents: quantity > 0 ? Math.round(revenueCents / quantity) : null,
        reason: "Venda no PDV",
        referenceId: saleId,
      });
    }
  }
}
