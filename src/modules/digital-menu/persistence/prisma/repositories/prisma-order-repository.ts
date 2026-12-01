import { PrismaDatabaseSingleton } from "@/infra/database/prisma";
import { inject, injectable } from "tsyringe";
import { Order } from "@/modules/digital-menu/entities/order";
import { OrderStatus } from "@/modules/digital-menu/entities/value-objects/order-status";
import { IOrderRepository } from "@/modules/digital-menu/repositories/order-repository";
import { PrismaOrderMapper } from "@/modules/digital-menu/persistence/prisma/mappers/prisma-order-mapper";

@injectable()
export class PrismaOrderRepository implements IOrderRepository {
  private prisma = PrismaDatabaseSingleton.getInstance();

  constructor(@inject(PrismaOrderMapper) private readonly mapper: PrismaOrderMapper) {}

  async getById(id: string): Promise<Order | null> {
    const record = await this.prisma.order.findUnique({ where: { id }, include: { items: true } });
    return record ? this.mapper.toDomain(record) : null;
  }

  async listByEstablishment(establishmentId: string, statuses: OrderStatus[]): Promise<Order[]> {
    const records = await this.prisma.order.findMany({
      where: { establishmentId, status: { in: statuses } },
      include: { items: true },
      orderBy: { createdAt: "asc" },
      take: 200,
    });
    return records.map((record) => this.mapper.toDomain(record));
  }

  async nextDailyNumber(establishmentId: string, businessDate: string): Promise<number> {
    // Upsert com chave única vira INSERT ... ON CONFLICT DO UPDATE no Postgres:
    // dois pedidos simultâneos nunca recebem o mesmo número.
    const counter = await this.prisma.orderCounter.upsert({
      where: { establishmentId_businessDate: { establishmentId, businessDate } },
      update: { lastNumber: { increment: 1 } },
      create: { establishmentId, businessDate, lastNumber: 1 },
    });
    return counter.lastNumber;
  }

  async save(order: Order): Promise<Order> {
    const data = this.mapper.toPersistence(order);
    const exists = await this.prisma.order.findUnique({ where: { id: order.id }, select: { id: true } });

    if (exists) {
      // Itens de um pedido são imutáveis depois de enviado; só o pedido muda (status).
      await this.prisma.order.update({ where: { id: order.id }, data });
    } else {
      await this.prisma.order.create({
        data: {
          ...data,
          items: { create: order.items.map(({ id, menuItemId, name, unitPrice, quantity, notes }) => ({
            id,
            menuItemId,
            name,
            unitPriceCents: unitPrice.cents,
            quantity,
            notes,
          })) },
        },
      });
    }

    return order;
  }
}
