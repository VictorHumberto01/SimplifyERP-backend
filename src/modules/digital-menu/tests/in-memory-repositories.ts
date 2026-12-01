import { KitchenSettings } from "../entities/kitchen-settings";
import { Menu } from "../entities/menu";
import { Order } from "../entities/order";
import { Table } from "../entities/table";
import { OrderStatus } from "../entities/value-objects/order-status";
import { IKitchenSettingsRepository } from "../repositories/kitchen-settings-repository";
import { IMenuRepository } from "../repositories/menu-repository";
import { IOrderRepository } from "../repositories/order-repository";
import { ITableRepository } from "../repositories/table-repository";

function upsert<T extends { id: string }>(items: T[], entity: T) {
  const index = items.findIndex((item) => item.id === entity.id);
  if (index === -1) items.push(entity);
  else items[index] = entity;
  return entity;
}

export class InMemoryMenuRepository implements IMenuRepository {
  items: Menu[] = [];
  async getByEstablishmentId(establishmentId: string) {
    return this.items.find((menu) => menu.establishmentId === establishmentId) ?? null;
  }
  async save(menu: Menu) {
    return upsert(this.items, menu);
  }
}

export class InMemoryTableRepository implements ITableRepository {
  items: Table[] = [];
  private active() {
    return this.items.filter((table) => !table.deletedAt);
  }
  async listByEstablishmentId(establishmentId: string) {
    return this.active().filter((table) => table.establishmentId === establishmentId);
  }
  async getById(id: string) {
    return this.active().find((table) => table.id === id) ?? null;
  }
  async getByQrCodeToken(token: string) {
    return this.active().find((table) => table.qrCodeToken.value === token) ?? null;
  }
  async getByLabel(establishmentId: string, label: string) {
    return (
      this.active().find(
        (table) => table.establishmentId === establishmentId && table.label.toLowerCase() === label.toLowerCase(),
      ) ?? null
    );
  }
  async save(table: Table) {
    return upsert(this.items, table);
  }
}

export class InMemoryOrderRepository implements IOrderRepository {
  items: Order[] = [];
  private counters = new Map<string, number>();
  async getById(id: string) {
    return this.items.find((order) => order.id === id) ?? null;
  }
  async listByEstablishment(establishmentId: string, statuses: OrderStatus[]) {
    return this.items.filter((order) => order.establishmentId === establishmentId && statuses.includes(order.status));
  }
  async nextDailyNumber(establishmentId: string, businessDate: string) {
    const key = `${establishmentId}:${businessDate}`;
    const next = (this.counters.get(key) ?? 0) + 1;
    this.counters.set(key, next);
    return next;
  }
  async save(order: Order) {
    return upsert(this.items, order);
  }
}

export class InMemoryKitchenSettingsRepository implements IKitchenSettingsRepository {
  items: KitchenSettings[] = [];
  async getByEstablishmentId(establishmentId: string) {
    return this.items.find((settings) => settings.establishmentId === establishmentId) ?? null;
  }
  async save(settings: KitchenSettings) {
    const index = this.items.findIndex((item) => item.establishmentId === settings.establishmentId);
    if (index === -1) this.items.push(settings);
    else this.items[index] = settings;
    return settings;
  }
}
