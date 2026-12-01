import { randomUUID } from "crypto";
import { Product } from "../entities/product";
import { IStockMovement, StockMovementType } from "../entities/stock-movement";
import { IListProductsFilters, IMovementSearch, INewStockMovement, IProductRepository } from "../repositories/product-repository";

export class InMemoryProductRepository implements IProductRepository {
  items: Product[] = [];
  movements: IStockMovement[] = [];

  async list(establishmentId: string, filters: IListProductsFilters = {}) {
    const term = filters.search?.toLowerCase();
    return this.items.filter(
      (p) =>
        p.establishmentId === establishmentId &&
        !p.deletedAt &&
        (!filters.activeOnly || p.active) &&
        (!filters.lowStock || p.isLowStock) &&
        (!term || p.name.toLowerCase().includes(term) || p.barcode === filters.search || p.sku?.toLowerCase() === term),
    );
  }
  async getById(id: string) {
    return this.items.find((p) => p.id === id && !p.deletedAt) ?? null;
  }
  async getByCode(establishmentId: string, field: "sku" | "barcode", value: string) {
    return (
      this.items.find(
        (p) => p.establishmentId === establishmentId && !p.deletedAt && p[field]?.toLowerCase() === value.toLowerCase(),
      ) ?? null
    );
  }
  async save(product: Product) {
    const index = this.items.findIndex((p) => p.id === product.id);
    if (index === -1) this.items.push(product);
    else this.items[index] = product;
    return product;
  }
  async applyMovement(productId: string, movement: INewStockMovement) {
    const product = this.items.find((p) => p.id === productId)!;
    (product as unknown as { props: { stockQuantity: number } }).props.stockQuantity += movement.quantity;
    const record: IStockMovement = {
      id: randomUUID(),
      productId,
      type: movement.type,
      quantity: movement.quantity,
      balanceAfter: product.stockQuantity,
      unitCostCents: movement.unitCostCents ?? null,
      unitPriceCents: movement.unitPriceCents ?? null,
      reason: movement.reason ?? null,
      referenceId: movement.referenceId ?? null,
      createdById: movement.createdById ?? null,
      createdAt: new Date(),
    };
    this.movements.push(record);
    return record;
  }
  async applyPurchase(
    productId: string,
    data: { quantity: number; unitCostCents: number; reason?: string | null; referenceId?: string | null; createdById?: string | null },
  ) {
    const product = this.items.find((p) => p.id === productId)!;
    const props = (product as unknown as { props: { costCents: number | null; lastPurchaseCostCents: number | null } }).props;
    props.costCents = Product.weightedAverageCost(product.stockQuantity, product.costCents, data.quantity, data.unitCostCents);
    props.lastPurchaseCostCents = data.unitCostCents;
    return this.applyMovement(productId, { ...data, type: "PURCHASE" });
  }

  async searchMovements(establishmentId: string, search: IMovementSearch) {
    const ids = new Set(this.items.filter((p) => p.establishmentId === establishmentId).map((p) => p.id));
    return this.movements
      .filter(
        (m) =>
          ids.has(m.productId) &&
          (!search.productId || m.productId === search.productId) &&
          (!search.types?.length || search.types.includes(m.type)) &&
          (!search.referenceIds || (m.referenceId && search.referenceIds.includes(m.referenceId))) &&
          (!search.from || m.createdAt >= search.from) &&
          (!search.to || m.createdAt < search.to),
      )
      .reverse()
      .slice(0, search.limit ?? 200);
  }

  async hasMovement(productId: string, type: StockMovementType, referenceId: string) {
    return this.movements.some((m) => m.productId === productId && m.type === type && m.referenceId === referenceId);
  }
  async listMovements(productId: string) {
    return this.movements.filter((m) => m.productId === productId).reverse();
  }
}
