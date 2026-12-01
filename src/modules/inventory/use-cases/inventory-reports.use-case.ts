import { inject, injectable } from "tsyringe";
import { IInventoryContext } from "../dtos/inventory.dto";
import { StockMovementType } from "../entities/stock-movement";
import { IProductRepository } from "../repositories/product-repository";
import { ISupplierRepository } from "../repositories/procurement-repositories";

const DAY = 24 * 60 * 60 * 1000;

/** Relatórios gerenciais do estoque (posição valorizada, curva ABC, reposição, produtos parados). */
@injectable()
export class InventoryReportsUseCase {
  constructor(
    @inject("productRepository") private readonly products: IProductRepository,
    @inject("supplierRepository") private readonly suppliers: ISupplierRepository,
  ) {}

  /** Quanto vale o estoque hoje: saldo × custo médio de cada produto. */
  async valuation(context: IInventoryContext) {
    const products = (await this.products.list(context.establishmentId)).filter((p) => p.trackStock && p.active);
    const rows = products.map((p) => ({
      productId: p.id,
      name: p.name,
      category: p.category,
      quantity: p.stockQuantity,
      unitCostCents: p.costCents,
      totalCostCents: p.stockQuantity > 0 && p.costCents != null ? p.stockQuantity * p.costCents : 0,
      totalPriceCents: p.stockQuantity > 0 ? p.stockQuantity * p.priceCents : 0,
    }));
    rows.sort((a, b) => b.totalCostCents - a.totalCostCents);
    return {
      totalCostCents: rows.reduce((sum, r) => sum + r.totalCostCents, 0),
      totalPriceCents: rows.reduce((sum, r) => sum + r.totalPriceCents, 0),
      productsWithoutCost: rows.filter((r) => r.unitCostCents == null && r.quantity > 0).length,
      negativeStock: rows.filter((r) => r.quantity < 0).length,
      rows,
    };
  }

  /**
   * Curva ABC pelo faturamento das vendas no período: A = produtos que somam
   * até 80% do faturamento, B = até 95%, C = o restante. Inclui margem.
   */
  async abc(context: IInventoryContext, days = 30) {
    const from = new Date(Date.now() - days * DAY);
    const [sales, products] = await Promise.all([
      this.products.searchMovements(context.establishmentId, { types: [StockMovementType.SALE], from, limit: 5000 }),
      this.products.list(context.establishmentId),
    ]);
    const names = new Map(products.map((p) => [p.id, p.name]));

    const byProduct = new Map<string, { quantity: number; revenueCents: number; costCents: number; withoutCost: boolean }>();
    for (const m of sales) {
      const sold = -m.quantity;
      const entry = byProduct.get(m.productId) ?? { quantity: 0, revenueCents: 0, costCents: 0, withoutCost: false };
      entry.quantity += sold;
      entry.revenueCents += sold * (m.unitPriceCents ?? 0);
      if (m.unitCostCents == null) entry.withoutCost = true;
      else entry.costCents += sold * m.unitCostCents;
      byProduct.set(m.productId, entry);
    }

    const total = [...byProduct.values()].reduce((sum, e) => sum + e.revenueCents, 0);
    let cumulative = 0;
    const rows = [...byProduct.entries()]
      .sort((a, b) => b[1].revenueCents - a[1].revenueCents)
      .map(([productId, e]) => {
        // Classe pelo acumulado ANTES do produto: quem cruza a faixa ainda pertence a ela.
        const share = total ? cumulative / total : 0;
        cumulative += e.revenueCents;
        return {
          productId,
          name: names.get(productId) ?? "Produto removido",
          quantity: e.quantity,
          revenueCents: e.revenueCents,
          costCents: e.withoutCost ? null : e.costCents,
          marginCents: e.withoutCost ? null : e.revenueCents - e.costCents,
          sharePercent: total ? Math.round((e.revenueCents / total) * 1000) / 10 : 0,
          abcClass: share < 0.8 ? "A" : share < 0.95 ? "B" : "C",
        };
      });
    return { days, totalRevenueCents: total, rows };
  }

  /** Sugestão de compra: produtos no mínimo ou abaixo, completando até o estoque ideal. */
  async reorder(context: IInventoryContext) {
    const [products, suppliers] = await Promise.all([
      this.products.list(context.establishmentId, { activeOnly: true }),
      this.suppliers.list(context.establishmentId),
    ]);
    const supplierNames = new Map(suppliers.map((s) => [s.id, s.name]));
    const rows = products
      .filter((p) => p.suggestedPurchaseQuantity > 0)
      .map((p) => {
        const unitCost = p.lastPurchaseCostCents ?? p.costCents;
        return {
          productId: p.id,
          name: p.name,
          supplierId: p.supplierId,
          supplierName: p.supplierId ? (supplierNames.get(p.supplierId) ?? null) : null,
          stockQuantity: p.stockQuantity,
          minStock: p.minStock,
          maxStock: p.maxStock,
          suggestedQuantity: p.suggestedPurchaseQuantity,
          unitCostCents: unitCost,
          estimatedCostCents: unitCost != null ? unitCost * p.suggestedPurchaseQuantity : null,
        };
      })
      .sort((a, b) => (a.supplierName ?? "~").localeCompare(b.supplierName ?? "~") || a.name.localeCompare(b.name));
    return { rows, estimatedTotalCents: rows.reduce((sum, r) => sum + (r.estimatedCostCents ?? 0), 0) };
  }

  /** Produtos parados: têm saldo, mas não venderam no período (capital empatado). */
  async stale(context: IInventoryContext, days = 30) {
    const from = new Date(Date.now() - days * DAY);
    const [sales, products] = await Promise.all([
      this.products.searchMovements(context.establishmentId, { types: [StockMovementType.SALE], from, limit: 5000 }),
      this.products.list(context.establishmentId, { activeOnly: true }),
    ]);
    const sold = new Set(sales.map((m) => m.productId));
    const rows = products
      .filter((p) => p.trackStock && p.stockQuantity > 0 && !sold.has(p.id))
      .map((p) => ({
        productId: p.id,
        name: p.name,
        stockQuantity: p.stockQuantity,
        tiedUpCents: p.costCents != null ? p.costCents * p.stockQuantity : null,
      }))
      .sort((a, b) => (b.tiedUpCents ?? 0) - (a.tiedUpCents ?? 0));
    return { days, rows };
  }
}
