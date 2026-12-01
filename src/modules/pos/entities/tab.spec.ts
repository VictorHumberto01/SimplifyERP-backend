import { BadRequestError } from "@/core/errors/bad-request.error";
import { DomainEvents } from "@/core/events/domain-events";
import { TabClosed } from "../events/tab-closed.event";
import { Tab, TabStatus } from "./tab";
import { PaymentMethod } from "./tab-payment";
import { Discount, DiscountType } from "./value-objects/discount";

function makeTab() {
  const tab = Tab.open({ tenantId: "t", establishmentId: "e", businessDate: "2026-12-01", number: 7 });
  tab.addItem({ name: "X-Burger", unitPriceCents: 3290, quantity: 2 });
  tab.addItem({ name: "Suco", unitPriceCents: 950, quantity: 1 });
  return tab; // subtotal 7530
}

describe("Tab (comanda)", () => {
  afterEach(() => {
    DomainEvents.clearHandlers();
    DomainEvents.clearMarkedAggregates();
  });

  it("opens with a default label and computes totals", () => {
    const tab = makeTab();
    expect(tab.label).toBe("Venda 7");
    expect(tab.subtotalCents).toBe(7530);
    expect(tab.totalCents).toBe(7530);
    expect(tab.remainingCents).toBe(7530);
  });

  it("applies percent (basis points) and amount discounts, never above subtotal", () => {
    const tab = makeTab();
    tab.setDiscount(Discount.create(DiscountType.PERCENT, 1000)); // 10%
    expect(tab.discountCents).toBe(753);
    expect(tab.totalCents).toBe(6777);

    tab.setDiscount(Discount.create(DiscountType.AMOUNT, 999_999));
    expect(tab.totalCents).toBe(0);
    expect(() => Discount.create(DiscountType.PERCENT, 10_001)).toThrow(BadRequestError);
  });

  it("splits payments, gives change for cash and closes only when fully paid", () => {
    const tab = makeTab();
    const handler = vi.fn();
    DomainEvents.register(handler, TabClosed.name);

    tab.registerPayment({ method: PaymentMethod.PIX, amountCents: 3000 });
    expect(() => tab.close("op")).toThrow(BadRequestError);
    expect(() => tab.registerPayment({ method: PaymentMethod.CREDIT_CARD, amountCents: 9999 })).toThrow(BadRequestError);

    const cash = tab.registerPayment({ method: PaymentMethod.CASH, amountCents: 4530, receivedCents: 5000 });
    expect(cash.change.cents).toBe(470);
    expect(tab.remainingCents).toBe(0);

    tab.close("op");
    DomainEvents.dispatchEventsForAggregate(tab.id);
    expect(tab.status).toBe(TabStatus.CLOSED);
    expect(handler).toHaveBeenCalledOnce();
  });

  it("rejects cash received below the amount", () => {
    const tab = makeTab();
    expect(() => tab.registerPayment({ method: PaymentMethod.CASH, amountCents: 2000, receivedCents: 1000 })).toThrow(
      BadRequestError,
    );
  });

  it("never lets the total drop below what was already paid", () => {
    const tab = makeTab();
    tab.registerPayment({ method: PaymentMethod.DEBIT_CARD, amountCents: 7000 });
    const juice = tab.items[1];
    expect(() => tab.removeItem(juice.id)).toThrow(BadRequestError);
    expect(() => tab.setDiscount(Discount.create(DiscountType.PERCENT, 2000))).toThrow(BadRequestError);

    tab.removePayment(tab.payments[0].id);
    tab.removeItem(juice.id);
    expect(tab.totalCents).toBe(6580);
  });

  it("closed or canceled tabs are immutable; cancel requires no payments and a reason", () => {
    const tab = makeTab();
    tab.registerPayment({ method: PaymentMethod.PIX, amountCents: 100 });
    expect(() => tab.cancel("cliente desistiu", "owner")).toThrow(BadRequestError);
    tab.removePayment(tab.payments[0].id);
    expect(() => tab.cancel("x", "owner")).toThrow(BadRequestError);

    tab.cancel("cliente desistiu", "owner");
    expect(tab.status).toBe(TabStatus.CANCELED);
    expect(() => tab.addItem({ name: "Água", unitPriceCents: 500, quantity: 1 })).toThrow(BadRequestError);
  });

  it("empty tabs cannot take payments or be closed", () => {
    const tab = Tab.open({ tenantId: "t", establishmentId: "e", businessDate: "d", number: 1, label: "Balcão" });
    expect(() => tab.registerPayment({ method: PaymentMethod.PIX, amountCents: 100 })).toThrow(BadRequestError);
    expect(() => tab.close(null)).toThrow(BadRequestError);
  });
});

describe("Tab rollback", () => {
  it("a rejected change leaves the tab exactly as it was", () => {
    const tab = Tab.open({ tenantId: "t", establishmentId: "e", businessDate: "d", number: 1 });
    const burger = tab.addItem({ name: "X-Burger", unitPriceCents: 3000, quantity: 2 });
    tab.registerPayment({ method: PaymentMethod.PIX, amountCents: 6000 });

    expect(() => tab.changeItemQuantity(burger.id, 1)).toThrow(BadRequestError);
    expect(() => tab.removeItem(burger.id)).toThrow(BadRequestError);
    expect(() => tab.setDiscount(Discount.create(DiscountType.PERCENT, 500))).toThrow(BadRequestError);

    expect(tab.items).toHaveLength(1);
    expect(burger.quantity).toBe(2);
    expect(tab.discount).toBeNull();
    expect(tab.totalCents).toBe(6000);
  });
});

describe("Tab item merging", () => {
  it("adding the same catalog product again increments its line (like scanning twice)", () => {
    const tab = Tab.open({ tenantId: "t", establishmentId: "e", businessDate: "d", number: 1 });
    tab.addItem({ productId: "p1", name: "Água", unitPriceCents: 400, quantity: 1 });
    tab.addItem({ productId: "p1", name: "Água", unitPriceCents: 400, quantity: 2 });
    tab.addItem({ productId: "p1", name: "Água", unitPriceCents: 400, quantity: 1, notes: "gelada" });
    tab.addItem({ name: "Avulso", unitPriceCents: 100, quantity: 1 });
    tab.addItem({ name: "Avulso", unitPriceCents: 100, quantity: 1 });

    expect(tab.items.map((i) => `${i.name}:${i.quantity}`)).toEqual(["Água:3", "Água:1", "Avulso:1", "Avulso:1"]);
  });
});
