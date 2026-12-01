import { BadRequestError } from "@/core/errors/bad-request.error";
import { MenuCatalogGateway } from "@/modules/digital-menu/contracts/menu-catalog-gateway";
import { ProductCatalogGateway } from "@/modules/inventory/contracts/product-catalog-gateway";
import { inject, injectable } from "tsyringe";
import { IAddTabItemDto, IPosContext } from "../dtos/pos.dto";
import { ITabRepository } from "../repositories/tab-repository";
import { GetTabUseCase } from "./get-tab.use-case";
import { SaleCatalog } from "./sale-catalog";

/** Lançar, alterar quantidade e remover itens de uma comanda aberta. */
@injectable()
export class ManageTabItemsUseCase {
  constructor(
    @inject("tabRepository") private readonly tabRepository: ITabRepository,
    @inject(GetTabUseCase) private readonly getTab: GetTabUseCase,
    @inject(MenuCatalogGateway) private readonly catalog: MenuCatalogGateway,
    @inject(ProductCatalogGateway) private readonly products: ProductCatalogGateway,
    @inject(SaleCatalog) private readonly saleCatalog: SaleCatalog,
  ) {}

  async add(context: IPosContext, tabId: string, data: IAddTabItemDto) {
    const { tab } = await this.getTab.execute(context, tabId);

    let item;
    if (data.productId) {
      // Preço e nome sempre do Estoque, nunca do cliente.
      if (!(await this.saleCatalog.sources(context)).inventory) throw new BadRequestError("O módulo Estoque não está ativo.");
      const product = await this.products.getSellable(context.establishmentId, data.productId);
      if (!product) throw new BadRequestError("Produto não encontrado ou inativo no estoque.");
      item = tab.addItem({
        productId: product.id,
        name: product.name,
        unitPriceCents: product.priceCents,
        quantity: data.quantity,
        notes: data.notes,
      });
    } else if (data.menuItemId) {
      if (!(await this.saleCatalog.sources(context)).menu) throw new BadRequestError("O módulo Cardápio Digital não está ativo.");
      // Preço e nome sempre do catálogo, nunca do cliente.
      const product = await this.catalog.getItem(context.establishmentId, data.menuItemId);
      if (!product) throw new BadRequestError("Produto não encontrado no cardápio.");
      if (!product.available) throw new BadRequestError(`"${product.name}" está marcado como esgotado no cardápio.`);
      item = tab.addItem({
        menuItemId: product.id,
        name: product.name,
        unitPriceCents: product.priceCents,
        quantity: data.quantity,
        notes: data.notes,
      });
    } else {
      if (!data.name || data.unitPriceCents == null) {
        throw new BadRequestError("Informe um produto ou o nome e o preço do item avulso.");
      }
      item = tab.addItem({ name: data.name, unitPriceCents: data.unitPriceCents, quantity: data.quantity, notes: data.notes });
    }

    await this.tabRepository.save(tab);
    return { tab, item };
  }

  async changeQuantity(context: IPosContext, tabId: string, itemId: string, quantity: number) {
    const { tab } = await this.getTab.execute(context, tabId);
    tab.changeItemQuantity(itemId, quantity);
    await this.tabRepository.save(tab);
    return { tab };
  }

  async remove(context: IPosContext, tabId: string, itemId: string) {
    const { tab } = await this.getTab.execute(context, tabId);
    tab.removeItem(itemId);
    await this.tabRepository.save(tab);
    return { tab };
  }
}
