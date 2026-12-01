import { randomUUID } from "crypto";
import { Product } from "../entities/product";
import { IStockMovement, StockMovementType } from "../entities/stock-movement";
import { IListProductsFilters, INewStockMovement, IProductRepository } from "../repositories/product-repository";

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
      reason: movement.reason ?? null,
      referenceId: movement.referenceId ?? null,
      createdById: movement.createdById ?? null,
      createdAt: new Date(),
    };
    this.movements.push(record);
    return record;
  }
  async hasMovement(productId: string, type: StockMovementType, referenceId: string) {
    return this.movements.some((m) => m.productId === productId && m.type === type && m.referenceId === referenceId);
  }
  async listMovements(productId: string) {
    return this.movements.filter((m) => m.productId === productId).reverse();
  }
}
