import { Menu as PrismaMenu, MenuItem as PrismaMenuItem } from "@prisma/client";
import { injectable } from "tsyringe";
import { Menu } from "@/modules/digital-menu/entities/menu";
import { MenuItem } from "@/modules/digital-menu/entities/menu-item";
import { Price } from "@/modules/digital-menu/entities/value-objects/price";

export type PrismaMenuWithItems = PrismaMenu & { items: PrismaMenuItem[] };

@injectable()
export class PrismaMenuMapper {
  toDomain(record: PrismaMenuWithItems): Menu {
    return Menu.create(
      {
        tenantId: record.tenantId,
        establishmentId: record.establishmentId,
        publishedAt: record.publishedAt,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        items: record.items.map((item) =>
          MenuItem.create(
            {
              name: item.name,
              description: item.description,
              category: item.category,
              price: Price.fromCents(item.priceCents),
              available: item.available,
              position: item.position,
              createdAt: item.createdAt,
              updatedAt: item.updatedAt,
            },
            item.id,
          ),
        ),
      },
      record.id,
    );
  }

  toPersistence(menu: Menu): PrismaMenu {
    return {
      id: menu.id,
      tenantId: menu.tenantId,
      establishmentId: menu.establishmentId,
      publishedAt: menu.publishedAt,
      createdAt: menu.createdAt,
      updatedAt: menu.updatedAt,
    };
  }

  itemToPersistence(menuId: string, item: MenuItem): PrismaMenuItem {
    return {
      id: item.id,
      menuId,
      name: item.name,
      description: item.description,
      category: item.category,
      priceCents: item.price.cents,
      available: item.available,
      position: item.position,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }
}
