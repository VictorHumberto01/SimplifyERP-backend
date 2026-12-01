import { BadRequestError } from "@/core/errors/bad-request.error";
import { DomainEvents } from "@/core/events/domain-events";
import { Order } from "./order";
import { OrderItem } from "./order-item";
import { Price } from "./value-objects/price";
import { OrderStatus } from "./value-objects/order-status";

function makeOrder() {
  return Order.place({
    tenantId: "t",
    establishmentId: "e",
    tableId: "table",
    tableLabel: "Mesa 1",
    businessDate: "2026-12-01",
    dailyNumber: 1,
    items: [
      OrderItem.create({ menuItemId: "a", name: "Burger", unitPrice: Price.fromCents(3290), quantity: 2, notes: null }),
      OrderItem.create({ menuItemId: "b", name: "Suco", unitPrice: Price.fromCents(900), quantity: 1, notes: " sem gelo " }),
    ],
  });
}

describe("Order", () => {
  afterEach(() => DomainEvents.clearMarkedAggregates());

  it("computes the total from item snapshots", () => {
    const order = makeOrder();
    expect(order.total.cents).toBe(3290 * 2 + 900);
    expect(order.status).toBe(OrderStatus.PENDING);
    expect(order.items[1].notes).toBe("sem gelo");
  });

  it("walks the kitchen flow and stamps timestamps", () => {
    const order = makeOrder();
    order.changeStatus(OrderStatus.PREPARING);
    expect(order.preparingAt).toBeInstanceOf(Date);
    order.changeStatus(OrderStatus.READY);
    expect(order.readyAt).toBeInstanceOf(Date);
    order.changeStatus(OrderStatus.DELIVERED);
    expect(order.deliveredAt).toBeInstanceOf(Date);
  });

  it("allows stepping back one stage and clears the undone stamp", () => {
    const order = makeOrder();
    order.changeStatus(OrderStatus.PREPARING);
    order.changeStatus(OrderStatus.READY);
    order.changeStatus(OrderStatus.PREPARING);
    expect(order.readyAt).toBeNull();
  });

  it("rejects skipping stages and changing finished orders", () => {
    const order = makeOrder();
    expect(() => order.changeStatus(OrderStatus.DELIVERED)).toThrow(BadRequestError);
    order.changeStatus(OrderStatus.CANCELED);
    expect(() => order.changeStatus(OrderStatus.PREPARING)).toThrow(BadRequestError);
  });

  it("rejects empty orders and invalid quantities", () => {
    expect(() =>
      Order.place({ tenantId: "t", establishmentId: "e", tableId: "x", tableLabel: "1", businessDate: "d", dailyNumber: 1, items: [] }),
    ).toThrow(BadRequestError);
    expect(() =>
      OrderItem.create({ menuItemId: "a", name: "x", unitPrice: Price.fromCents(1), quantity: 0, notes: null }),
    ).toThrow(BadRequestError);
  });
});
