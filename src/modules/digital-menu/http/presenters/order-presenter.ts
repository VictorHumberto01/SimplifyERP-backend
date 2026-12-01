import { Order } from "@/modules/digital-menu/entities/order";

export class OrderPresenter {
  private static items(order: Order) {
    return order.items.map((item) => ({
      id: item.id,
      menuItemId: item.menuItemId,
      name: item.name,
      quantity: item.quantity,
      unitPriceCents: item.unitPrice.cents,
      notes: item.notes,
    }));
  }

  static toKitchen(order: Order) {
    return {
      id: order.id,
      number: order.dailyNumber,
      status: order.status,
      tableId: order.tableId,
      tableLabel: order.tableLabel,
      customerName: order.customerName,
      notes: order.notes,
      totalCents: order.total.cents,
      items: OrderPresenter.items(order),
      createdAt: order.createdAt,
      preparingAt: order.preparingAt,
      readyAt: order.readyAt,
    };
  }

  static toPublic(order: Order) {
    return {
      id: order.id,
      number: order.dailyNumber,
      status: order.status,
      tableLabel: order.tableLabel,
      customerName: order.customerName,
      notes: order.notes,
      totalCents: order.total.cents,
      items: OrderPresenter.items(order),
      createdAt: order.createdAt,
      readyAt: order.readyAt,
    };
  }
}
