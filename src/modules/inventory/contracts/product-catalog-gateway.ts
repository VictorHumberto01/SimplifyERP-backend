import { inject, injectable } from "tsyringe";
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
}
