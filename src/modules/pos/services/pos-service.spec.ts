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
import { InMemoryCashSessionRepository } from "../tests/in-memory-cash-repositories";
import { CashRegisterUseCase } from "../use-cases/cash-register.use-case";
import { InMemoryDailyClosingRepository } from "../tests/in-memory-cash-repositories";
import { BillingUseCase } from "../use-cases/billing.use-case";
import { CashService } from "./cash-service";
import { toBusinessDate } from "@/core/utils/business-date";
import { CheckoutTabUseCase } from "../use-cases/checkout-tab.use-case";
import { DailySummaryUseCase } from "../use-cases/daily-summary.use-case";
import { GetTabUseCase } from "../use-cases/get-tab.use-case";
import { IntakeOrderUseCase } from "../use-cases/intake-order.use-case";
import { ManageTabItemsUseCase } from "../use-cases/manage-tab-items.use-case";
import { OpenTabUseCase } from "../use-cases/open-tab.use-case";
import { posChannel, PosService } from "./pos-service";

const owner: IRequester = { accountId: "owner", tenantId: "tenant-1", canManageEstablishment: true, workstationId: null };
const cashier: IRequester = { accountId: "cashier", tenantId: "tenant-1", canManageEstablishment: false, workstationId: null };
const otherTenant: IRequester = { accountId: "x", tenantId: "tenant-2", canManageEstablishment: true, workstationId: null };

async function build(active: ModuleKey[] = [ModuleKey.POS, ModuleKey.DIGITAL_MENU], openCash = true) {
  const gateway = {
    getPrimaryEstablishment: async (tenantId: string) => ({ id: `est-${tenantId}`, tenantId, name: "Casa" }),
    isModuleEnabled: async (_t: string, module: ModuleKey) => active.includes(module),
    listWorkstationNames: async () => ({}),
    verifyAdminPin: async (_t: string, pin: string) => (pin === "8080" ? { accountId: "owner", name: "Dona" } : null),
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
  const cashSessions = new InMemoryCashSessionRepository(tabs);
  const cash = new CashRegisterUseCase(cashSessions);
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
    cash,
    broker,
  );
  // Caixas abertos do painel e dos dois terminais usados nos testes.
  if (openCash) {
    for (const workstationId of [null, "ws-caixa-1", "ws-caixa-2"]) {
      await cash.open({ tenantId: "tenant-1", establishmentId: "est-tenant-1", workstationId }, { openingFloatCents: 0, openedById: "owner" });
    }
  }
  const stock = new StockMovementUseCase(products, new SaveProductUseCase(products));
  return { service, tabs, broker, burger, water, rice, products, stock, intake: new IntakeOrderUseCase(tabs, openTab), cash, cashSessions, gateway, productCatalog };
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

  it("cancel: the admin cancels directly; an operator needs the admin PIN; other tenants cannot see it", async () => {
    const { service } = await build();
    const { tab } = await service.open(cashier, {});
    await expect(service.cancel(cashier, tab.id, { reason: "teste" })).rejects.toThrow(ForbiddenError);
    await expect(service.cancel(cashier, tab.id, { reason: "teste", adminPin: "1111" })).rejects.toThrow(ForbiddenError);
    await expect(service.get(otherTenant, tab.id)).rejects.toThrow(ResourceNotFoundError);

    const { tab: canceled } = await service.cancel(cashier, tab.id, { reason: "cliente desistiu", adminPin: "8080" });
    expect(canceled.status).toBe("CANCELED");
    expect(canceled.closedById).toBe("owner"); // registrado em nome de quem autorizou

    const { tab: other } = await service.open(owner, {});
    expect((await service.cancel(owner, other.id, { reason: "aberta por engano" })).tab.status).toBe("CANCELED");
  });

  it("orders from the digital menu land on the table's open tab, without duplicates", async () => {
    const { intake, service, burger } = await build();
    const context = { tenantId: "tenant-1", establishmentId: "est-tenant-1", workstationId: null };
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
      expect(closed[0].items).toEqual([{ productId: rice.id, menuItemId: null, quantity: 3, unitPriceCents: 2799 }]);

      // Handler do Estoque (idempotente se o evento chegar duas vezes).
      const context = { tenantId: "tenant-1", establishmentId: "est-tenant-1", workstationId: null };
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

  describe("multiple POS terminals", () => {
    const caixa1: IRequester = { accountId: "op1", tenantId: "tenant-1", canManageEstablishment: false, workstationId: "ws-caixa-1" };
    const caixa2: IRequester = { accountId: "op2", tenantId: "tenant-1", canManageEstablishment: false, workstationId: "ws-caixa-2" };

    it("each terminal only sees and touches its own sales; the dashboard sees all", async () => {
      const { service } = await build();
      const { tab: sale1 } = await service.open(caixa1, { label: "Cliente A" });
      const { tab: sale2 } = await service.open(caixa2, { label: "Cliente B" });

      expect((await service.listOpen(caixa1)).tabs.map((t) => t.label)).toEqual(["Cliente A"]);
      expect((await service.listOpen(caixa2)).tabs.map((t) => t.label)).toEqual(["Cliente B"]);
      expect((await service.listOpen(owner)).tabs).toHaveLength(2);

      await expect(service.get(caixa2, sale1.id)).rejects.toThrow(ResourceNotFoundError);
      await expect(service.addItem(caixa2, sale1.id, { name: "X", unitPriceCents: 100, quantity: 1 })).rejects.toThrow(
        ResourceNotFoundError,
      );
      expect((await service.get(owner, sale2.id)).tab.workstationId).toBe("ws-caixa-2");
    });

    it("table sales are shared until a terminal takes the payment, then belong to it", async () => {
      const { service, intake, burger } = await build();
      const context = { tenantId: "tenant-1", establishmentId: "est-tenant-1", workstationId: null };
      const { tab } = await intake.execute(context, {
        orderId: "o1",
        dailyNumber: 1,
        tableId: "t4",
        tableLabel: "Mesa 4",
        items: [{ menuItemId: burger.id, name: "X-Burger", unitPriceCents: 3290, quantity: 1, notes: null }],
      });

      expect((await service.listOpen(caixa1)).tabs.map((t) => t.id)).toContain(tab.id);
      expect((await service.listOpen(caixa2)).tabs.map((t) => t.id)).toContain(tab.id);

      await service.registerPayment(caixa1, tab.id, { method: PaymentMethod.PIX, amountCents: 1000 });
      expect((await service.listOpen(caixa2)).tabs.map((t) => t.id)).not.toContain(tab.id);
      await expect(service.close(caixa2, tab.id)).rejects.toThrow(ResourceNotFoundError);
    });

    it("the daily summary is per terminal on the terminal and broken down by terminal on the dashboard", async () => {
      const { service } = await build();
      for (const [requester, cents] of [[caixa1, 1000], [caixa1, 500], [caixa2, 2000]] as const) {
        const { tab } = await service.open(requester, {});
        await service.addItem(requester, tab.id, { name: "Item", unitPriceCents: cents, quantity: 1 });
        await service.registerPayment(requester, tab.id, { method: PaymentMethod.CASH, amountCents: cents });
        await service.close(requester, tab.id);
      }

      expect((await service.summary(caixa1)).totalCents).toBe(1500);
      expect((await service.summary(caixa2)).totalCents).toBe(2000);
      const all = await service.summary(owner);
      expect(all.totalCents).toBe(3500);
      expect(all.byWorkstation).toEqual([
        { workstationId: "ws-caixa-2", closedCount: 1, totalCents: 2000 },
        { workstationId: "ws-caixa-1", closedCount: 2, totalCents: 1500 },
      ]);
    });
  });

  describe("refund (estorno)", () => {
    it("operators refund only with the admin PIN; the admin refunds directly", async () => {
      const { service } = await build();
      const { tab } = await service.open(cashier, {});
      await service.addItem(cashier, tab.id, { name: "Item", unitPriceCents: 1000, quantity: 1 });
      const { payment } = await service.registerPayment(cashier, tab.id, { method: PaymentMethod.CASH, amountCents: 1000 });

      await expect(service.refundPayment(cashier, tab.id, payment.id)).rejects.toThrow(ForbiddenError);
      await expect(service.refundPayment(cashier, tab.id, payment.id, { adminPin: "1111" })).rejects.toThrow(ForbiddenError);
      expect((await service.get(cashier, tab.id)).tab.paidCents).toBe(1000);

      const { tab: refunded } = await service.refundPayment(cashier, tab.id, payment.id, { adminPin: "8080" });
      expect(refunded.paidCents).toBe(0);

      const { payment: again } = await service.registerPayment(cashier, tab.id, { method: PaymentMethod.PIX, amountCents: 1000 });
      expect((await service.refundPayment(owner, tab.id, again.id)).tab.payments).toHaveLength(0);
    });
  });

  describe("cash register (caixa) and daily billing", () => {
    const caixa1: IRequester = { accountId: "op1", tenantId: "tenant-1", canManageEstablishment: false, workstationId: "ws-caixa-1" };

    async function buildCash(active: ModuleKey[] = [ModuleKey.POS, ModuleKey.INVENTORY]) {
      const ctx = await build(active, false);
      const billing = new BillingUseCase(ctx.tabs, new InMemoryDailyClosingRepository(), ctx.cash, ctx.gateway, ctx.productCatalog);
      const cashService = new CashService(ctx.service, ctx.gateway, ctx.cash, billing);
      return { ...ctx, cashService };
    }

    async function sell(service: PosService, requester: IRequester, cents: number, method: PaymentMethod, receivedCents?: number) {
      const { tab } = await service.open(requester, {});
      await service.addItem(requester, tab.id, { name: "Item", unitPriceCents: cents, quantity: 1 });
      await service.registerPayment(requester, tab.id, { method, amountCents: cents, receivedCents });
      await service.close(requester, tab.id);
      return tab;
    }

    it("payments need an open cash session and are tied to it", async () => {
      const { service, cashService, tabs } = await buildCash();
      const { tab } = await service.open(caixa1, {});
      await service.addItem(caixa1, tab.id, { name: "Item", unitPriceCents: 1000, quantity: 1 });
      await expect(service.registerPayment(caixa1, tab.id, { method: PaymentMethod.PIX, amountCents: 1000 })).rejects.toThrow(
        "Abra o caixa",
      );

      const opened = await cashService.open(caixa1, { openingFloatCents: 10000 });
      await expect(cashService.open(caixa1, { openingFloatCents: 0 })).rejects.toThrow(BadRequestError);
      await service.registerPayment(caixa1, tab.id, { method: PaymentMethod.PIX, amountCents: 1000 });
      expect((await tabs.getById(tab.id))!.payments[0].cashSessionId).toBe(opened.session.id);
    });

    it("supply, withdrawal with admin PIN and blind closing with difference", async () => {
      const { service, cashService } = await buildCash();
      await cashService.open(caixa1, { openingFloatCents: 10000 }); // R$ 100 de troco
      await sell(service, caixa1, 2500, PaymentMethod.CASH, 5000); // troco de 25 sai do recebido
      await sell(service, caixa1, 4000, PaymentMethod.CREDIT_CARD);
      await cashService.supply(caixa1, { amountCents: 2000, reason: "Moedas" });

      await expect(cashService.withdraw(caixa1, { amountCents: 5000 })).rejects.toThrow(ForbiddenError);
      await expect(cashService.withdraw(caixa1, { amountCents: 999999, adminPin: "8080" })).rejects.toThrow("maior que o dinheiro");
      const afterWithdrawal = await cashService.withdraw(caixa1, { amountCents: 5000, reason: "Cofre", adminPin: "8080" });
      expect(afterWithdrawal.session.movements.find((m) => m.type === "WITHDRAWAL")?.authorizedById).toBe("owner");
      // 100 + 25 + 20 − 50
      expect(afterWithdrawal.expected.CASH).toBe(9500);
      expect(afterWithdrawal.expected.CREDIT_CARD).toBe(4000);

      await expect(cashService.close(caixa1, { counted: {} })).rejects.toThrow("dinheiro contado");
      const closed = await cashService.close(caixa1, { counted: { CASH: 9300 }, notes: "Faltou troco" });
      expect(closed.session.isOpen).toBe(false);
      expect(closed.session.differenceCents).toBe(-200); // cartão não informado = conferido
      expect(closed.session.counted?.CREDIT_CARD).toBe(4000);
      await expect(cashService.supply(caixa1, { amountCents: 100 })).rejects.toThrow("fechado");
    });

    it("a terminal cannot close its cash while an open sale holds a payment of it", async () => {
      const { service, cashService } = await buildCash();
      await cashService.open(caixa1, { openingFloatCents: 0 });
      const { tab } = await service.open(caixa1, {});
      await service.addItem(caixa1, tab.id, { name: "Item", unitPriceCents: 3000, quantity: 1 });
      await service.registerPayment(caixa1, tab.id, { method: PaymentMethod.CASH, amountCents: 1000 });
      await expect(cashService.close(caixa1, { counted: { CASH: 1000 } })).rejects.toThrow("vendas abertas");
    });

    it("billing report: gross, discount, net, CMV, profit and the day closing", async () => {
      const { service, cashService, rice, stock, products } = await buildCash();
      await cashService.open(owner, { openingFloatCents: 0 });
      // Custo médio do arroz: R$ 20,00
      const product = (await products.getById(rice.id))!;
      product.update({ costCents: 2000 });
      await products.save(product);

      const { tab } = await service.open(owner, {});
      await service.addItem(owner, tab.id, { productId: rice.id, quantity: 2 });
      await service.addItem(owner, tab.id, { name: "Sacola", unitPriceCents: 102, quantity: 1 });
      await service.setDiscount(owner, tab.id, { type: DiscountType.AMOUNT, value: 100 });
      await service.registerPayment(owner, tab.id, { method: PaymentMethod.PIX, amountCents: 2 * 2799 + 2 });
      await service.close(owner, tab.id);
      await stock.consumeForSale({ tenantId: "tenant-1", establishmentId: "est-tenant-1" }, tab.id, [
        { productId: rice.id, quantity: 2, unitPriceCents: 2799 },
      ]);

      await expect(cashService.report(cashier)).rejects.toThrow(ForbiddenError);
      const report = await cashService.report(owner);
      expect(report).toMatchObject({
        salesCount: 1,
        grossCents: 5700,
        discountCents: 100,
        netCents: 5600,
        costCents: 4000,
        grossProfitCents: 1600,
        untrackedRevenueCents: 102,
      });
      expect(report.byMethod.PIX).toBe(5600);
      expect(report.topItems[0]).toMatchObject({ name: "Arroz 5kg", quantity: 2, revenueCents: 5598 });

      const today = toBusinessDate();
      await expect(cashService.closeDay(owner, today, (r) => r)).rejects.toThrow("caixas abertos");
      await cashService.close(owner, { counted: { CASH: 0 } });
      const closing = await cashService.closeDay(owner, today, (r) => ({ netCents: r.netCents }));
      expect(closing.snapshot).toEqual({ netCents: 5600 });
      expect(await cashService.closings(owner)).toHaveLength(1);
      // Refazer sobrescreve o mesmo dia.
      await cashService.closeDay(owner, today, (r) => ({ netCents: r.netCents }));
      expect(await cashService.closings(owner)).toHaveLength(1);
    });

    it("without the Inventory module there is no CMV", async () => {
      const { service, cashService } = await buildCash([ModuleKey.POS]);
      await cashService.open(owner, { openingFloatCents: 0 });
      await sell(service, owner, 1000, PaymentMethod.CASH);
      const report = await cashService.report(owner);
      expect(report.costCents).toBeNull();
      expect(report.marginPercent).toBeNull();
    });
  });
});
