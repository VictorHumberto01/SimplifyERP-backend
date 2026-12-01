import { Order as PrismaOrder, OrderItem as PrismaOrderItem } from "@prisma/client";
import { injectable } from "tsyringe";
import { Order } from "@/modules/digital-menu/entities/order";
import { OrderItem } from "@/modules/digital-menu/entities/order-item";
import { Price } from "@/modules/digital-menu/entities/value-objects/price";

export type PrismaOrderWithItems = PrismaOrder & { items: PrismaOrderItem[] };

@injectable()
export class PrismaOrderMapper {
  toDomain(record: PrismaOrderWithItems): Order {
    return Order.restore(
      {
        tenantId: record.tenantId,
        establishmentId: record.establishmentId,
        tableId: record.tableId,
        tableLabel: record.tableLabel,
        businessDate: record.businessDate,
        dailyNumber: record.dailyNumber,
        status: record.status,
        customerName: record.customerName,
        notes: record.notes,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        preparingAt: record.preparingAt,
        readyAt: record.readyAt,
        deliveredAt: record.deliveredAt,
        canceledAt: record.canceledAt,
        items: record.items.map((item) =>
          OrderItem.create(
            {
              menuItemId: item.menuItemId,
              name: item.name,
              unitPrice: Price.fromCents(item.unitPriceCents),
              quantity: item.quantity,
              notes: item.notes,
            },
            item.id,
          ),
        ),
      },
      record.id,
    );
  }

  toPersistence(order: Order): PrismaOrder {
    return {
      id: order.id,
      tenantId: order.tenantId,
      establishmentId: order.establishmentId,
      tableId: order.tableId,
      tableLabel: order.tableLabel,
      businessDate: order.businessDate,
      dailyNumber: order.dailyNumber,
      status: order.status,
      customerName: order.customerName,
      notes: order.notes,
      totalCents: order.total.cents,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      preparingAt: order.preparingAt,
      readyAt: order.readyAt,
      deliveredAt: order.deliveredAt,
      canceledAt: order.canceledAt,
    };
  }

  itemToPersistence(orderId: string, item: OrderItem): PrismaOrderItem {
    return {
      id: item.id,
      orderId,
      menuItemId: item.menuItemId,
      name: item.name,
      unitPriceCents: item.unitPrice.cents,
      quantity: item.quantity,
      notes: item.notes,
    };
  }
}
