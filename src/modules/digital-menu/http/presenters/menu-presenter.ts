import { Menu } from "@/modules/digital-menu/entities/menu";
import { MenuItem } from "@/modules/digital-menu/entities/menu-item";

export class MenuPresenter {
  static item(item: MenuItem) {
    return {
      id: item.id,
      name: item.name,
      description: item.description,
      category: item.category,
      priceCents: item.price.cents,
      available: item.available,
      position: item.position,
    };
  }

  static toHttp(menu: Menu) {
    return {
      id: menu.id,
      published: menu.isPublished,
      publishedAt: menu.publishedAt,
      updatedAt: menu.updatedAt,
      items: menu.items.map(MenuPresenter.item),
    };
  }

  /** Versão pública: só itens disponíveis, sem metadados internos. */
  static toPublic(menu: Menu) {
    return {
      items: menu.availableItems.map(({ id, name, description, category, price }) => ({
        id,
        name,
        description,
        category,
        priceCents: price.cents,
      })),
    };
  }
}
