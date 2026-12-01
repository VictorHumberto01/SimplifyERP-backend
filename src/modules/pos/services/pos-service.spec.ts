import { BadRequestError } from "@/core/errors/bad-request.error";
import { DomainEvents } from "@/core/events/domain-events";
import { ForbiddenError } from "@/core/errors/forbidden-error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { IRequester } from "@/modules/core/contracts/requester";
import { MenuCatalogGateway } from "@/modules/digital-menu/contracts/menu-catalog-gateway";
import { ProductCatalogGateway } from "@/modules/inventory/contracts/product-catalog-gateway";
import { Product } from "@/modules/inventory/entities/product";
import { InMemoryProductRepository } from "@/modules/inventory/tests/in-memory-product-repository";
import { SaveProductUseCase } from "@/modules/inventory/use-cases/save-product.use-case";
import { StockMovementUseCase } from "@/modules/inventory/use-cases/stock-movement.use-case";
import { TabClosed } from "../events/tab-closed.event";
import { SaleCatalog } from "../use-cases/sale-catalog";
import { Menu } from "@/modules/digital-menu/entities/menu";
import { InMemoryMenuRepository } from "@/modules/digital-menu/tests/in-memory-repositories";
import { InMemoryRealtimeBroker } from "@/tests/in-memory-realtime-broker";
import { ModuleKey } from "@prisma/client";
import { PaymentMethod } from "../entities/tab-payment";
import { DiscountType } from "../entities/value-objects/discount";
import { InMemoryTabRepository } from "../tests/in-memory-tab-repository";
import { CheckoutTabUseCase } from "../use-cases/checkout-tab.use-case";
import { DailySummaryUseCase } from "../use-cases/daily-summary.use-case";
import { GetTabUseCase } from "../use-cases/get-tab.use-case";
import { IntakeOrderUseCase } from "../use-cases/intake-order.use-case";
import { ManageTabItemsUseCase } from "../use-cases/manage-tab-items.use-case";
import { OpenTabUseCase } from "../use-cases/open-tab.use-case";
import { posChannel, PosService } from "./pos-service";

const owner: IRequester = { accountId: "owner", tenantId: "tenant-1", canManageEstablishment: true };
const cashier: IRequester = { accountId: "cashier", tenantId: "tenant-1", canManageEstablishment: false };
const otherTenant: IRequester = { accountId: "x", tenantId: "tenant-2", canManageEstablishment: true };

async function build(active: ModuleKey[] = [ModuleKey.POS, ModuleKey.DIGITAL_MENU]) {
  const gateway = {
    getPrimaryEstablishment: async (tenantId: string) => ({ id: `est-${tenantId}`, tenantId, name: "Casa" }),
    isModuleEnabled: async (_t: string, module: ModuleKey) => active.includes(module),
  } as unknown as CoreGateway;

  const menus = new InMemoryMenuRepository();
  const menu = Menu.create({ tenantId: "tenant-1", establishmentId: "est-tenant-1" });
  const burger = menu.addItem({ name: "X-Burger", priceCents: 3290, category: "Lanches" });
  const water = menu.addItem({ name: "Água", priceCents: 500, available: false });
  await menus.save(menu);

  const products = new InMemoryProductRepository();
  const rice = Product.create({ tenantId: "tenant-1", establishmentId: "est-tenant-1", name: "Arroz 5kg", barcode: "7891000100103", priceCents: 2799 });
  await products.save(rice);
  const productCatalog = new ProductCatalogGateway(products);

  const tabs = new InMemoryTabRepository();
  const broker = new InMemoryRealtimeBroker();
  const getTab = new GetTabUseCase(tabs);
  const openTab = new OpenTabUseCase(tabs);
  const catalog = new MenuCatalogGateway(menus);
  const saleCatalog = new SaleCatalog(gateway, productCatalog, catalog);
  const service = new PosService(
    gateway,
    saleCatalog,
    tabs,
    getTab,
    openTab,
    new ManageTabItemsUseCase(tabs, getTab, catalog, productCatalog, saleCatalog),
    new CheckoutTabUseCase(tabs, getTab),
    new DailySummaryUseCase(tabs),
    broker,
  );
  const stock = new StockMovementUseCase(products, new SaveProductUseCase(products));
  return { service, tabs, broker, burger, water, rice, products, stock, intake: new IntakeOrderUseCase(tabs, openTab) };
}

describe("PosService", () => {
  afterEach(() => {
    DomainEvents.clearHandlers();
    DomainEvents.clearMarkedAggregates();
  });

  it("runs a full counter sale: open, add from catalog and loose item, discount, split payment, close", async () => {
    const { service, broker, burger } = await build();

    const { tab } = await service.open(cashier, { label: "Balcão" });
    expect(tab.number).toBe(1);

    await service.addItem(cashier, tab.id, { menuItemId: burger.id, quantity: 2, unitPriceCents: 1 }); // preço do cliente é ignorado
    await service.addItem(cashier, tab.id, { name: "Taxa de rolha", unitPriceCents: 2000, quantity: 1 });
    await service.setDiscount(cashier, tab.id, { type: DiscountType.AMOUNT, value: 580 });

    let current = (await service.get(cashier, tab.id)).tab;
    expect(current.subtotalCents).toBe(3290 * 2 + 2000);
    expect(current.totalCents).toBe(8000);

    await service.registerPayment(cashier, tab.id, { method: PaymentMethod.CREDIT_CARD, amountCents: 5000 });
    const { payment } = await service.registerPayment(cashier, tab.id, {
      method: PaymentMethod.CASH,
      amountCents: 3000,
      receivedCents: 5000,
    });
    expect(payment.change.cents).toBe(2000);

    current = (await service.close(cashier, tab.id)).tab;
    expect(current.status).toBe("CLOSED");
    expect((await service.listOpen(cashier)).tabs).toHaveLength(0);
    expect(broker.published.every((p) => p.channel === posChannel("est-tenant-1"))).toBe(true);

    const summary = await service.summary(owner);
    expect(summary.totalCents).toBe(8000);
    expect(summary.byMethod.CREDIT_CARD).toBe(5000);
    expect(summary.byMethod.CASH).toBe(3000);
    expect(summary.changeCents).toBe(2000);
    expect(summary.averageTicketCents).toBe(8000);
  });

  it("rejects unavailable or unknown catalog products and incomplete loose items", async () => {
    const { service, water } = await build();
    const { tab } = await service.open(cashier, {});
    await expect(service.addItem(cashier, tab.id, { menuItemId: water.id, quantity: 1 })).rejects.toThrow(BadRequestError);
    await expect(service.addItem(cashier, tab.id, { quantity: 1 })).rejects.toThrow(BadRequestError);
    expect((await service.catalog(cashier)).items.map((i) => i.name)).toEqual(["X-Burger"]);
  });

  it("only the owner cancels tabs; other tenants cannot see them", async () => {
    const { service } = await build();
    const { tab } = await service.open(cashier, {});
    await expect(service.cancel(cashier, tab.id, { reason: "teste" })).rejects.toThrow(ForbiddenError);
    await expect(service.get(otherTenant, tab.id)).rejects.toThrow(ResourceNotFoundError);
    expect((await service.cancel(owner, tab.id, { reason: "aberta por engano" })).tab.status).toBe("CANCELED");
  });

  it("orders from the digital menu land on the table's open tab, without duplicates", async () => {
    const { intake, service, burger } = await build();
    const context = { tenantId: "tenant-1", establishmentId: "est-tenant-1" };
    const order = (orderId: string, number: number) => ({
      orderId,
      dailyNumber: number,
      tableId: "table-4",
      tableLabel: "Mesa 4",
      items: [{ menuItemId: burger.id, name: "X-Burger", unitPriceCents: 3290, quantity: 1, notes: "sem cebola" }],
    });

    const first = await intake.execute(context, order("o1", 1));
    const second = await intake.execute(context, order("o2", 2));
    await intake.execute(context, order("o2", 2)); // evento repetido

    expect(second.tab.id).toBe(first.tab.id);
    expect(second.tab.label).toBe("Mesa 4");
    expect(second.tab.items).toHaveLength(2);
    expect(second.tab.items.every((i) => i.source === "DIGITAL_MENU")).toBe(true);

    // Fechou a comanda da mesa: o próximo pedido abre outra.
    await service.registerPayment(cashier, first.tab.id, { method: PaymentMethod.PIX, amountCents: 6580 });
    await service.close(cashier, first.tab.id);
    const next = await intake.execute(context, order("o3", 3));
    expect(next.tab.id).not.toBe(first.tab.id);
  });

  describe("agnostic catalog", () => {
    it("a business with only the PDV works as a plain cash register (loose items only)", async () => {
      const { service, rice, burger } = await build([ModuleKey.POS]);
      const catalog = await service.catalog(cashier);
      expect(catalog.sources).toEqual({ inventory: false, menu: false });
      expect(catalog.items).toHaveLength(0);

      const { tab } = await service.open(cashier, {});
      await expect(service.addItem(cashier, tab.id, { productId: rice.id, quantity: 1 })).rejects.toThrow(BadRequestError);
      await expect(service.addItem(cashier, tab.id, { menuItemId: burger.id, quantity: 1 })).rejects.toThrow(BadRequestError);
      const { tab: withLoose } = await service.addItem(cashier, tab.id, { name: "Recarga", unitPriceCents: 2000, quantity: 1 });
      expect(withLoose.totalCents).toBe(2000);
    });

    it("a market (PDV + Estoque) sells stock products and the closed sale lowers the stock", async () => {
      const { service, rice, products, stock } = await build([ModuleKey.POS, ModuleKey.INVENTORY]);
      await products.applyMovement(rice.id, { type: "IN", quantity: 10 });

      const catalog = await service.catalog(cashier);
      expect(catalog.items.map((i) => `${i.source}:${i.name}:${i.barcode}:${i.stockQuantity}`)).toEqual([
        "INVENTORY:Arroz 5kg:7891000100103:10",
      ]);

      const closed: TabClosed[] = [];
      DomainEvents.register((event) => closed.push(event as TabClosed), TabClosed.name);

      const { tab } = await service.open(cashier, {});
      await service.addItem(cashier, tab.id, { productId: rice.id, quantity: 3, unitPriceCents: 1 });
      await service.registerPayment(cashier, tab.id, { method: PaymentMethod.DEBIT_CARD, amountCents: 3 * 2799 });
      await service.close(cashier, tab.id);

      expect(closed).toHaveLength(1);
      expect(closed[0].items).toEqual([{ productId: rice.id, menuItemId: null, quantity: 3 }]);

      // Handler do Estoque (idempotente se o evento chegar duas vezes).
      const context = { tenantId: "tenant-1", establishmentId: "est-tenant-1" };
      await stock.consumeForSale(context, tab.id, [{ productId: rice.id, quantity: 3 }]);
      await stock.consumeForSale(context, tab.id, [{ productId: rice.id, quantity: 3 }]);
      expect((await products.getById(rice.id))!.stockQuantity).toBe(7);
    });

    it("a restaurant with both modules sees products and menu items", async () => {
      const { service } = await build([ModuleKey.POS, ModuleKey.INVENTORY, ModuleKey.DIGITAL_MENU]);
      const { items, sources } = await service.catalog(cashier);
      expect(sources).toEqual({ inventory: true, menu: true });
      expect(items.map((i) => i.source).sort()).toEqual(["INVENTORY", "MENU"]);
    });
  });
});
