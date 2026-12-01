import { Product } from "@/modules/inventory/entities/product";
import { IStockMovement } from "@/modules/inventory/entities/stock-movement";

export class ProductPresenter {
  static toHttp(product: Product) {
    return {
      id: product.id,
      name: product.name,
      sku: product.sku,
      barcode: product.barcode,
      category: product.category,
      unit: product.unit,
      priceCents: product.priceCents,
      costCents: product.costCents,
      trackStock: product.trackStock,
      stockQuantity: product.stockQuantity,
      minStock: product.minStock,
      lowStock: product.isLowStock,
      active: product.active,
      updatedAt: product.updatedAt,
    };
  }

  static movement(movement: IStockMovement) {
    return {
      id: movement.id,
      type: movement.type,
      quantity: movement.quantity,
      balanceAfter: movement.balanceAfter,
      reason: movement.reason,
      referenceId: movement.referenceId,
      createdAt: movement.createdAt,
    };
  }
}
