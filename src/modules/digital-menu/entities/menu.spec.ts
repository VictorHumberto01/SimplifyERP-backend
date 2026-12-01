import { BadRequestError } from "@/core/errors/bad-request.error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { DomainEvents } from "@/core/events/domain-events";
import { MenuPublished } from "../events/menu-published.event";
import { Menu } from "./menu";
import { KitchenSettings } from "./kitchen-settings";
import { Price } from "./value-objects/price";
import { QrCodeToken } from "./value-objects/qr-code-token";

describe("Menu", () => {
  afterEach(() => {
    DomainEvents.clearHandlers();
    DomainEvents.clearMarkedAggregates();
  });

  it("adds items at the end and keeps them ordered", () => {
    const menu = Menu.create({ tenantId: "t", establishmentId: "e" });
    const first = menu.addItem({ name: "Pão de queijo", priceCents: 800, category: " Entradas " });
    const second = menu.addItem({ name: "Café", priceCents: 600 });

    expect(first.category).toBe("Entradas");
    expect(menu.items.map((item) => item.id)).toEqual([first.id, second.id]);
    expect(second.position).toBe(1);
  });

  it("cannot publish without an available item and raises MenuPublished when it can", () => {
    const menu = Menu.create({ tenantId: "t", establishmentId: "e" });
    expect(() => menu.publish()).toThrow(BadRequestError);

    const item = menu.addItem({ name: "Café", priceCents: 600, available: false });
    expect(() => menu.publish()).toThrow(BadRequestError);

    const handler = vi.fn();
    DomainEvents.register(handler, MenuPublished.name);
    menu.updateItem(item.id, { available: true });
    menu.publish();
    DomainEvents.dispatchEventsForAggregate(menu.id);

    expect(menu.isPublished).toBe(true);
    expect(handler).toHaveBeenCalledOnce();
  });

  it("fails on unknown items", () => {
    const menu = Menu.create({ tenantId: "t", establishmentId: "e" });
    expect(() => menu.removeItem("missing")).toThrow(ResourceNotFoundError);
  });
});

describe("Value objects", () => {
  it("Price only accepts integer, non-negative cents", () => {
    expect(Price.fromCents(1990).cents).toBe(1990);
    expect(() => Price.fromCents(19.9)).toThrow(BadRequestError);
    expect(() => Price.fromCents(-1)).toThrow(BadRequestError);
  });

  it("QrCodeToken is random and url-safe", () => {
    const a = QrCodeToken.generate().value;
    const b = QrCodeToken.generate().value;
    expect(a).not.toBe(b);
    expect(QrCodeToken.isValid(a)).toBe(true);
    expect(QrCodeToken.isValid("../etc")).toBe(false);
  });
});

describe("KitchenSettings", () => {
  it("requires warning < late within range", () => {
    const settings = KitchenSettings.defaults("e", "t");
    expect(settings.warningAfterMinutes).toBe(10);
    expect(() => settings.update(20, 20)).toThrow(BadRequestError);
    expect(() => settings.update(0, 10)).toThrow(BadRequestError);
    settings.update(5, 15);
    expect(settings.lateAfterMinutes).toBe(15);
  });
});
