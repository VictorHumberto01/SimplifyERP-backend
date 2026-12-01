import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { ICatalogItem, MenuCatalogGateway } from "@/modules/digital-menu/contracts/menu-catalog-gateway";
import { ISellableProduct, ProductCatalogGateway } from "@/modules/inventory/contracts/product-catalog-gateway";
import { ModuleKey } from "@prisma/client";
import { inject, injectable } from "tsyringe";
import { IPosContext } from "../dtos/pos.dto";

export type CatalogSource = "INVENTORY" | "MENU";

export interface ISaleCatalogItem {
  source: CatalogSource;
  id: string;
  name: string;
  category: string | null;
  priceCents: number;
  sku: string | null;
  barcode: string | null;
  unit: string | null;
  /** Só produtos do Estoque com controle de saldo. */
  stockQuantity: number | null;
}

/**
 * O PDV é agnóstico: vende do que o negócio tiver ativo. Estoque ativo → produtos
 * (mercado, loja); Cardápio Digital ativo → itens do cardápio (restaurante);
 * os dois → ambos; nenhum → só itens avulsos (funciona como caixa).
 */
@injectable()
export class SaleCatalog {
  constructor(
    @inject(CoreGateway) private readonly coreGateway: CoreGateway,
    @inject(ProductCatalogGateway) private readonly products: ProductCatalogGateway,
    @inject(MenuCatalogGateway) private readonly menu: MenuCatalogGateway,
  ) {}

  async sources(context: IPosContext) {
    const [inventory, menu] = await Promise.all([
      this.coreGateway.isModuleEnabled(context.tenantId, ModuleKey.INVENTORY),
      this.coreGateway.isModuleEnabled(context.tenantId, ModuleKey.DIGITAL_MENU),
    ]);
    return { inventory, menu };
  }

  async list(context: IPosContext): Promise<{ sources: { inventory: boolean; menu: boolean }; items: ISaleCatalogItem[] }> {
    const sources = await this.sources(context);
    const [products, menuItems] = await Promise.all([
      sources.inventory ? this.products.listSellable(context.establishmentId) : Promise.resolve<ISellableProduct[]>([]),
      sources.menu ? this.menu.listItems(context.establishmentId) : Promise.resolve<ICatalogItem[]>([]),
    ]);

    return {
      sources,
      items: [
        ...products.map((p) => ({
          source: "INVENTORY" as const,
          id: p.id,
          name: p.name,
          category: p.category,
          priceCents: p.priceCents,
          sku: p.sku,
          barcode: p.barcode,
          unit: p.unit,
          stockQuantity: p.trackStock ? p.stockQuantity : null,
        })),
        ...menuItems
          .filter((i) => i.available)
          .map((i) => ({
            source: "MENU" as const,
            id: i.id,
            name: i.name,
            category: i.category,
            priceCents: i.priceCents,
            sku: null,
            barcode: null,
            unit: null,
            stockQuantity: null,
          })),
      ],
    };
  }
}
