import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { inject, injectable } from "tsyringe";
import { IInventoryContext } from "../dtos/inventory.dto";
import { InventoryCount, InventoryCountStatus } from "../entities/inventory-count";
import { StockMovementType } from "../entities/stock-movement";
import { IProductRepository } from "../repositories/product-repository";
import { IInventoryCountRepository } from "../repositories/procurement-repositories";

/** Inventário por contagem física, com acerto automático das diferenças. */
@injectable()
export class InventoryCountUseCase {
  constructor(
    @inject("inventoryCountRepository") private readonly counts: IInventoryCountRepository,
    @inject("productRepository") private readonly products: IProductRepository,
  ) {}

  async get(context: IInventoryContext, id: string) {
    const count = await this.counts.getById(id);
    if (!count || count.establishmentId !== context.establishmentId) throw new ResourceNotFoundError("Contagem não encontrada.");
    return count;
  }

  list(context: IInventoryContext, status?: InventoryCountStatus) {
    return this.counts.list(context.establishmentId, status);
  }

  /** Abre a contagem com os produtos ativos que controlam estoque (opcionalmente de uma categoria). */
  async start(context: IInventoryContext, data: { category?: string | null; notes?: string | null }, createdById: string | null) {
    const products = (await this.products.list(context.establishmentId, { activeOnly: true })).filter(
      (p) => p.trackStock && (!data.category || p.category?.toLowerCase() === data.category.toLowerCase()),
    );
    const count = InventoryCount.start({ ...context, productIds: products.map((p) => p.id), notes: data.notes, createdById });
    await this.counts.save(count);
    return count;
  }

  async setCounts(context: IInventoryContext, id: string, counts: { productId: string; countedQuantity: number | null }[]) {
    const count = await this.get(context, id);
    count.setCounts(counts);
    await this.counts.save(count);
    return count;
  }

  /** Finaliza: para cada item contado, a diferença contado − sistema vira movimentação de inventário. */
  async finish(context: IInventoryContext, id: string, finishedById: string | null) {
    const count = await this.get(context, id);
    const stock = new Map<string, { quantity: number; cost: number | null }>();
    for (const item of count.countedItems) {
      const product = await this.products.getById(item.productId);
      if (product) stock.set(product.id, { quantity: product.stockQuantity, cost: product.costCents });
    }

    count.finish(finishedById, (productId) => stock.get(productId)?.quantity ?? 0);
    const reference = `Inventário de ${count.createdAt.toLocaleDateString("pt-BR")}`;
    for (const item of count.countedItems) {
      const diff = (item.countedQuantity ?? 0) - (item.expectedQuantity ?? 0);
      if (diff === 0 || !stock.has(item.productId)) continue;
      await this.products.applyMovement(item.productId, {
        type: StockMovementType.INVENTORY_COUNT,
        quantity: diff,
        unitCostCents: stock.get(item.productId)!.cost,
        reason: reference,
        referenceId: count.id,
        createdById: finishedById,
      });
    }
    await this.counts.save(count);
    return count;
  }

  async cancel(context: IInventoryContext, id: string) {
    const count = await this.get(context, id);
    count.cancel();
    await this.counts.save(count);
    return count;
  }
}
