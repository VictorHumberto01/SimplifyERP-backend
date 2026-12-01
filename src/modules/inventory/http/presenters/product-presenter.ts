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
      brand: product.brand,
      supplierId: product.supplierId,
      unit: product.unit,
      priceCents: product.priceCents,
      costCents: product.costCents,
      lastPurchaseCostCents: product.lastPurchaseCostCents,
      marginPercent: product.marginPercent,
      trackStock: product.trackStock,
      stockQuantity: product.stockQuantity,
      minStock: product.minStock,
      maxStock: product.maxStock,
      lowStock: product.isLowStock,
      active: product.active,
      updatedAt: product.updatedAt,
    };
  }

  static movement(movement: IStockMovement) {
    return {
      id: movement.id,
      productId: movement.productId,
      type: movement.type,
      quantity: movement.quantity,
      balanceAfter: movement.balanceAfter,
      unitCostCents: movement.unitCostCents,
      unitPriceCents: movement.unitPriceCents,
      reason: movement.reason,
      referenceId: movement.referenceId,
      createdAt: movement.createdAt,
    };
  }
}
