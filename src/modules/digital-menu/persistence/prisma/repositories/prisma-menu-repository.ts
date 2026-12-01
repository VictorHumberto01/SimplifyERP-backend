import { PrismaDatabaseSingleton } from "@/infra/database/prisma";
import { inject, injectable } from "tsyringe";
import { Menu } from "@/modules/digital-menu/entities/menu";
import { IMenuRepository } from "@/modules/digital-menu/repositories/menu-repository";
import { PrismaMenuMapper } from "@/modules/digital-menu/persistence/prisma/mappers/prisma-menu-mapper";

@injectable()
export class PrismaMenuRepository implements IMenuRepository {
  private prisma = PrismaDatabaseSingleton.getInstance();

  constructor(@inject(PrismaMenuMapper) private readonly mapper: PrismaMenuMapper) {}

  async getByEstablishmentId(establishmentId: string): Promise<Menu | null> {
    const record = await this.prisma.menu.findUnique({
      where: { establishmentId },
      include: { items: true },
    });
    return record ? this.mapper.toDomain(record) : null;
  }

  async save(menu: Menu): Promise<Menu> {
    const data = this.mapper.toPersistence(menu);
    const items = menu.items.map((item) => this.mapper.itemToPersistence(menu.id, item));

    await this.prisma.$transaction(async (tx) => {
      await tx.menu.upsert({ where: { id: menu.id }, update: data, create: data });

      await tx.menuItem.deleteMany({
        where: { menuId: menu.id, id: { notIn: items.map((item) => item.id) } },
      });

      for (const item of items) {
        await tx.menuItem.upsert({ where: { id: item.id }, update: item, create: item });
      }
    });

    return menu;
  }
}
