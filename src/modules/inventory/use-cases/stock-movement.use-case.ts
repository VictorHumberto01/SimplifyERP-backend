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
}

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
    if (data.type === "IN" && data.quantity < 0) throw new BadRequestError("Entrada deve ter quantidade positiva.");
    if (data.type === "ADJUSTMENT" && !data.reason?.trim()) {
      throw new BadRequestError("Informe o motivo do acerto (ex.: contagem, perda, avaria).");
    }

    const movement = await this.products.applyMovement(product.id, {
      type: data.type === "IN" ? StockMovementType.IN : StockMovementType.ADJUSTMENT,
      quantity: data.quantity,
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
    const quantities = new Map<string, number>();
    for (const item of items) quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);

    for (const [productId, quantity] of quantities) {
      const product = await this.products.getById(productId);
      if (!product || product.establishmentId !== context.establishmentId || !product.trackStock) continue;
      if (await this.products.hasMovement(productId, StockMovementType.SALE, saleId)) continue;
      await this.products.applyMovement(productId, {
        type: StockMovementType.SALE,
        quantity: -quantity,
        reason: "Venda no PDV",
        referenceId: saleId,
      });
    }
  }
}
