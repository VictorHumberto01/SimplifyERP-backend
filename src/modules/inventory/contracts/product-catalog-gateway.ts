import { inject, injectable } from "tsyringe";
import { StockMovementType } from "../entities/stock-movement";
import { IProductRepository } from "../repositories/product-repository";

export interface ISellableProduct {
  id: string;
  name: string;
  category: string | null;
  priceCents: number;
  sku: string | null;
  barcode: string | null;
  unit: string;
  trackStock: boolean;
  stockQuantity: number;
}

/**
 * Contrato público do Estoque: produtos ativos como catálogo de venda (o PDV usa).
 * DTOs simples, nunca a entidade do módulo.
 */
@injectable()
export class ProductCatalogGateway {
  constructor(@inject("productRepository") private readonly products: IProductRepository) {}

  async listSellable(establishmentId: string): Promise<ISellableProduct[]> {
    const products = await this.products.list(establishmentId, { activeOnly: true });
    return products.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      priceCents: p.priceCents,
      sku: p.sku,
      barcode: p.barcode,
      unit: p.unit,
      trackStock: p.trackStock,
      stockQuantity: p.stockQuantity,
    }));
  }

  async getSellable(establishmentId: string, productId: string): Promise<ISellableProduct | null> {
    const product = await this.products.getById(productId);
    if (!product || product.establishmentId !== establishmentId || !product.active) return null;
    return (await this.listSellable(establishmentId)).find((p) => p.id === productId) ?? null;
  }

  /**
   * Custo das mercadorias vendidas (CMV) por venda do PDV, a partir das baixas
   * de estoque (custo médio do momento da venda). Vendas sem baixa (itens do
   * cardápio, avulsos) não aparecem; produtos sem custo cadastrado são contados.
   */
  async costOfSales(establishmentId: string, saleIds: string[]): Promise<{
    bySale: Record<string, number>;
    totalCostCents: number;
    itemsWithoutCost: number;
  }> {
    if (saleIds.length === 0) return { bySale: {}, totalCostCents: 0, itemsWithoutCost: 0 };
    const movements = await this.products.searchMovements(establishmentId, {
      types: [StockMovementType.SALE],
      referenceIds: saleIds,
      limit: 5000,
    });
    const bySale: Record<string, number> = {};
    let itemsWithoutCost = 0;
    for (const m of movements) {
      if (!m.referenceId) continue;
      if (m.unitCostCents == null) {
        itemsWithoutCost += 1;
        continue;
      }
      bySale[m.referenceId] = (bySale[m.referenceId] ?? 0) + -m.quantity * m.unitCostCents;
    }
    return { bySale, totalCostCents: Object.values(bySale).reduce((a, b) => a + b, 0), itemsWithoutCost };
  }
}
