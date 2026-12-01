import { BadRequestError } from "@/core/errors/bad-request.error";
import { DuplicateResourceError } from "@/core/errors/duplicate-resource-error";
import { DomainEvents } from "@/core/events/domain-events";
import { ForbiddenError } from "@/core/errors/forbidden-error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { IRequester } from "@/modules/core/contracts/requester";
import { ModuleKey } from "@prisma/client";
import { OrderStatus } from "../entities/value-objects/order-status";
import { OrderPlaced } from "../events/order-placed.event";
import { kitchenChannel, setupKitchenRealtimeHandler } from "../events/kitchen-realtime-handler";
import { InMemoryRealtimeBroker } from "@/tests/in-memory-realtime-broker";
import {
  InMemoryKitchenSettingsRepository,
  InMemoryMenuRepository,
  InMemoryOrderRepository,
  InMemoryTableRepository,
} from "../tests/in-memory-repositories";
import { AddMenuItemUseCase } from "../use-cases/menu/add-menu-item.use-case";
import { GetOrCreateMenuUseCase } from "../use-cases/menu/get-or-create-menu.use-case";
import { RemoveMenuItemUseCase } from "../use-cases/menu/remove-menu-item.use-case";
import { SetMenuPublishedUseCase } from "../use-cases/menu/set-menu-published.use-case";
import { UpdateMenuItemUseCase } from "../use-cases/menu/update-menu-item.use-case";
import { DeleteTableUseCase } from "../use-cases/table/delete-table.use-case";
import { GetTableUseCase } from "../use-cases/table/get-table.use-case";
import { ListTablesUseCase } from "../use-cases/table/list-tables.use-case";
import { RegenerateTableQrCodeUseCase } from "../use-cases/table/regenerate-table-qr-code.use-case";
import { SaveTableUseCase } from "../use-cases/table/save-table.use-case";
import { ChangeOrderStatusUseCase } from "../use-cases/order/change-order-status.use-case";
import { GetTableOrderUseCase } from "../use-cases/order/get-table-order.use-case";
import { ListActiveOrdersUseCase } from "../use-cases/order/list-active-orders.use-case";
import { PlaceOrderUseCase } from "../use-cases/order/place-order.use-case";
import { GetKitchenSettingsUseCase } from "../use-cases/kitchen/get-kitchen-settings.use-case";
import { UpdateKitchenSettingsUseCase } from "../use-cases/kitchen/update-kitchen-settings.use-case";
import { EstablishmentContextService } from "./establishment-context-service";
import { KitchenService } from "./kitchen-service";
import { MenuService } from "./menu-service";
import { PublicMenuService } from "./public-menu-service";
import { TableService } from "./table-service";
import { container } from "tsyringe";

const owner: IRequester = { accountId: "owner", tenantId: "tenant-1", canManageEstablishment: true, workstationId: null };
const operator: IRequester = { accountId: "op", tenantId: "tenant-1", canManageEstablishment: false, workstationId: null };
const otherOwner: IRequester = { accountId: "o2", tenantId: "tenant-2", canManageEstablishment: true, workstationId: null };

function build(moduleEnabled = { value: true }) {
  const gateway = {
    getPrimaryEstablishment: async (tenantId: string) => ({ id: `est-${tenantId}`, tenantId, name: `Casa ${tenantId}` }),
    getEstablishment: async (id: string) => ({ id, tenantId: id.replace("est-", ""), name: "Casa" }),
    isModuleEnabled: async (_tenantId: string, module: ModuleKey) =>
      module === ModuleKey.DIGITAL_MENU ? moduleEnabled.value : false,
  } as unknown as CoreGateway;

  const menus = new InMemoryMenuRepository();
  const tables = new InMemoryTableRepository();
  const orders = new InMemoryOrderRepository();
  const settings = new InMemoryKitchenSettingsRepository();
  const broker = new InMemoryRealtimeBroker();
  const context = new EstablishmentContextService(gateway);

  const getOrCreate = new GetOrCreateMenuUseCase(menus);
  const menuService = new MenuService(
    context,
    getOrCreate,
    new AddMenuItemUseCase(menus, getOrCreate),
    new UpdateMenuItemUseCase(menus, getOrCreate),
    new RemoveMenuItemUseCase(menus, getOrCreate),
    new SetMenuPublishedUseCase(menus, getOrCreate),
  );
  const getTable = new GetTableUseCase(tables);
  const tableService = new TableService(
    context,
    new ListTablesUseCase(tables),
    new SaveTableUseCase(tables, getTable),
    new DeleteTableUseCase(tables, getTable),
    new RegenerateTableQrCodeUseCase(tables, getTable),
  );
  const getSettings = new GetKitchenSettingsUseCase(settings);
  const kitchenService = new KitchenService(
    context,
    new ListActiveOrdersUseCase(orders),
    new ChangeOrderStatusUseCase(orders),
    getSettings,
    new UpdateKitchenSettingsUseCase(settings, getSettings),
    broker,
  );
  const publicService = new PublicMenuService(
    gateway,
    tables,
    menus,
    new PlaceOrderUseCase(orders),
    new GetTableOrderUseCase(orders),
  );

  return { menuService, tableService, kitchenService, publicService, orders, broker, moduleEnabled };
}

async function setupPublishedMenu(s: ReturnType<typeof build>) {
  const { item: burger } = await s.menuService.addItem(owner, { name: "Burger", priceCents: 3290, category: "Lanches" });
  const { item: juice } = await s.menuService.addItem(owner, { name: "Suco", priceCents: 900 });
  await s.menuService.setPublished(owner, true);
  const { table } = await s.tableService.create(owner, { label: "Mesa 1" });
  return { burger, juice, table, token: table.qrCodeToken.value };
}

describe("Digital menu services", () => {
  afterEach(() => {
    DomainEvents.clearHandlers();
    DomainEvents.clearMarkedAggregates();
  });

  describe("menu", () => {
    it("only the owner edits the menu; operators can read it", async () => {
      const s = build();
      await s.menuService.addItem(owner, { name: "Café", priceCents: 600 });
      await expect(s.menuService.addItem(operator, { name: "Chá", priceCents: 500 })).rejects.toThrow(ForbiddenError);

      const { menu } = await s.menuService.get(operator);
      expect(menu.items).toHaveLength(1);
    });

    it("keeps tenants isolated", async () => {
      const s = build();
      await s.menuService.addItem(owner, { name: "Café", priceCents: 600 });
      const { menu } = await s.menuService.get(otherOwner);
      expect(menu.items).toHaveLength(0);
    });

    it("prevents a published menu from ending up with nothing to order", async () => {
      const s = build();
      const { burger, juice } = await setupPublishedMenu(s);
      await s.menuService.removeItem(owner, juice.id);
      await expect(s.menuService.updateItem(owner, burger.id, { available: false })).rejects.toThrow(BadRequestError);
    });
  });

  describe("tables", () => {
    it("rejects duplicated labels case-insensitively and sorts naturally", async () => {
      const s = build();
      await s.tableService.create(owner, { label: "Mesa 10" });
      await s.tableService.create(owner, { label: "Mesa 2" });
      await expect(s.tableService.create(owner, { label: "mesa 2" })).rejects.toThrow(DuplicateResourceError);

      const { tables } = await s.tableService.list(operator);
      expect(tables.map((t) => t.label)).toEqual(["Mesa 2", "Mesa 10"]);
    });

    it("regenerating the QR code invalidates the old link", async () => {
      const s = build();
      const { token, table } = await setupPublishedMenu(s);
      await s.tableService.regenerate(owner, table.id);
      await expect(s.publicService.getMenu(token)).rejects.toThrow(ResourceNotFoundError);
    });

    it("does not touch tables of another establishment", async () => {
      const s = build();
      const { table } = await s.tableService.create(owner, { label: "1" });
      await expect(s.tableService.delete(otherOwner, table.id)).rejects.toThrow(ResourceNotFoundError);
    });
  });

  describe("public ordering", () => {
    it("serves the published menu and places an order priced by the server", async () => {
      const s = build();
      const { burger, juice, token } = await setupPublishedMenu(s);

      const publicMenu = await s.publicService.getMenu(token);
      expect(publicMenu.table.label).toBe("Mesa 1");

      const { order } = await s.publicService.placeOrder(token, {
        customerName: "João",
        items: [
          { menuItemId: burger.id, quantity: 2, notes: "sem cebola" },
          { menuItemId: juice.id, quantity: 1 },
        ],
      });

      expect(order.total.cents).toBe(3290 * 2 + 900);
      expect(order.dailyNumber).toBe(1);
      expect(order.tableLabel).toBe("Mesa 1");

      const { order: second } = await s.publicService.placeOrder(token, { items: [{ menuItemId: juice.id, quantity: 1 }] });
      expect(second.dailyNumber).toBe(2);

      const { order: tracked } = await s.publicService.getOrder(token, order.id);
      expect(tracked.id).toBe(order.id);
    });

    it("refuses unpublished menus, disabled module, unknown and unavailable items", async () => {
      const s = build();
      const { burger, token } = await setupPublishedMenu(s);

      await expect(s.publicService.placeOrder(token, { items: [{ menuItemId: "nope", quantity: 1 }] })).rejects.toThrow(
        BadRequestError,
      );

      await s.menuService.addItem(owner, { name: "Sobremesa", priceCents: 1200, available: false });
      const { menu } = await s.menuService.get(owner);
      const unavailable = menu.items.find((i) => !i.available)!;
      await expect(
        s.publicService.placeOrder(token, { items: [{ menuItemId: unavailable.id, quantity: 1 }] }),
      ).rejects.toThrow(BadRequestError);

      s.moduleEnabled.value = false;
      await expect(s.publicService.getMenu(token)).rejects.toThrow(ResourceNotFoundError);
      s.moduleEnabled.value = true;

      await s.menuService.setPublished(owner, false);
      await expect(
        s.publicService.placeOrder(token, { items: [{ menuItemId: burger.id, quantity: 1 }] }),
      ).rejects.toThrow(ResourceNotFoundError);

      await expect(s.publicService.getMenu("token-que-nao-existe-123")).rejects.toThrow(ResourceNotFoundError);
    });

    it("does not let one table read another table's order", async () => {
      const s = build();
      const { burger, token } = await setupPublishedMenu(s);
      const { table: other } = await s.tableService.create(owner, { label: "Mesa 2" });
      const { order } = await s.publicService.placeOrder(token, { items: [{ menuItemId: burger.id, quantity: 1 }] });

      await expect(s.publicService.getOrder(other.qrCodeToken.value, order.id)).rejects.toThrow(ResourceNotFoundError);
    });
  });

  describe("kitchen", () => {
    it("operators move orders through the board; delivered orders leave it", async () => {
      const s = build();
      const { burger, token } = await setupPublishedMenu(s);
      const { order } = await s.publicService.placeOrder(token, { items: [{ menuItemId: burger.id, quantity: 1 }] });

      let board = await s.kitchenService.board(operator);
      expect(board.orders).toHaveLength(1);
      expect(board.settings.lateAfterMinutes).toBe(20);

      await s.kitchenService.changeStatus(operator, order.id, OrderStatus.PREPARING);
      await s.kitchenService.changeStatus(operator, order.id, OrderStatus.READY);
      await s.kitchenService.changeStatus(operator, order.id, OrderStatus.DELIVERED);

      board = await s.kitchenService.board(operator);
      expect(board.orders).toHaveLength(0);
      await expect(s.kitchenService.changeStatus(otherOwner, order.id, OrderStatus.CANCELED)).rejects.toThrow(
        ResourceNotFoundError,
      );
    });

    it("only the owner changes the time alerts", async () => {
      const s = build();
      await expect(
        s.kitchenService.updateSettings(operator, { warningAfterMinutes: 5, lateAfterMinutes: 10 }),
      ).rejects.toThrow(ForbiddenError);

      await s.kitchenService.updateSettings(owner, { warningAfterMinutes: 5, lateAfterMinutes: 10 });
      const { settings } = await s.kitchenService.getSettings(operator);
      expect(settings.warningAfterMinutes).toBe(5);
    });

    it("pushes realtime notices to the establishment's kitchen channel", async () => {
      const s = build();
      container.registerInstance("realtimeBroker", s.broker);
      setupKitchenRealtimeHandler();

      const received: unknown[] = [];
      await s.kitchenService.subscribe(operator, (payload) => received.push(payload));

      const { burger, token } = await setupPublishedMenu(s);
      const placed = vi.fn();
      DomainEvents.register(placed, OrderPlaced.name);
      const { order } = await s.publicService.placeOrder(token, { items: [{ menuItemId: burger.id, quantity: 1 }] });
      await s.kitchenService.changeStatus(operator, order.id, OrderStatus.PREPARING);

      expect(placed).toHaveBeenCalledOnce();
      expect(s.broker.published.every((p) => p.channel === kitchenChannel("est-tenant-1"))).toBe(true);
      expect(received).toEqual([
        { type: "order.placed", orderId: order.id, dailyNumber: 1 },
        { type: "order.status_changed", orderId: order.id, status: "PREPARING", previousStatus: "PENDING" },
      ]);
    });
  });
});
