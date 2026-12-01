import { Tab } from "@/modules/pos/entities/tab";

export class TabPresenter {
  static toHttp(tab: Tab) {
    return {
      id: tab.id,
      number: tab.number,
      label: tab.label,
      tableId: tab.tableId,
      workstationId: tab.workstationId,
      status: tab.status,
      fromDigitalMenu: tab.items.some((item) => item.source === "DIGITAL_MENU"),
      items: tab.items.map((item) => ({
        id: item.id,
        menuItemId: item.menuItemId,
        productId: item.productId,
        name: item.name,
        unitPriceCents: item.unitPrice.cents,
        quantity: item.quantity,
        subtotalCents: item.subtotalCents,
        notes: item.notes,
        source: item.source,
        orderNumber: item.orderNumber,
      })),
      discount: tab.discount ? { type: tab.discount.type, value: tab.discount.value } : null,
      subtotalCents: tab.subtotalCents,
      discountCents: tab.discountCents,
      totalCents: tab.totalCents,
      paidCents: tab.paidCents,
      remainingCents: tab.remainingCents,
      payments: tab.payments.map((payment) => ({
        id: payment.id,
        method: payment.method,
        amountCents: payment.amount.cents,
        receivedCents: payment.received?.cents ?? null,
        changeCents: payment.change.cents,
        createdAt: payment.createdAt,
      })),
      cancelReason: tab.cancelReason,
      openedAt: tab.openedAt,
      closedAt: tab.closedAt,
      updatedAt: tab.updatedAt,
    };
  }
}
