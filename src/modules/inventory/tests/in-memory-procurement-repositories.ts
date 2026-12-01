import { InventoryCount, InventoryCountStatus } from "../entities/inventory-count";
import { PurchaseEntry, PurchaseEntryStatus } from "../entities/purchase-entry";
import { Supplier } from "../entities/supplier";
import { IInventoryCountRepository, IPurchaseEntryRepository, ISupplierRepository } from "../repositories/procurement-repositories";

function upsert<T extends { id: string }>(items: T[], item: T) {
  const index = items.findIndex((i) => i.id === item.id);
  if (index === -1) items.push(item);
  else items[index] = item;
  return item;
}

export class InMemorySupplierRepository implements ISupplierRepository {
  items: Supplier[] = [];
  async list(establishmentId: string) {
    return this.items.filter((s) => s.establishmentId === establishmentId && !s.deletedAt);
  }
  async getById(id: string) {
    return this.items.find((s) => s.id === id && !s.deletedAt) ?? null;
  }
  async save(supplier: Supplier) {
    return upsert(this.items, supplier);
  }
}

export class InMemoryPurchaseEntryRepository implements IPurchaseEntryRepository {
  items: PurchaseEntry[] = [];
  async list(establishmentId: string, status?: PurchaseEntryStatus) {
    return this.items.filter((e) => e.establishmentId === establishmentId && (!status || e.status === status));
  }
  async getById(id: string) {
    return this.items.find((e) => e.id === id) ?? null;
  }
  async save(entry: PurchaseEntry) {
    return upsert(this.items, entry);
  }
}

export class InMemoryInventoryCountRepository implements IInventoryCountRepository {
  items: InventoryCount[] = [];
  async list(establishmentId: string, status?: InventoryCountStatus) {
    return this.items.filter((c) => c.establishmentId === establishmentId && (!status || c.status === status));
  }
  async getById(id: string) {
    return this.items.find((c) => c.id === id) ?? null;
  }
  async save(count: InventoryCount) {
    return upsert(this.items, count);
  }
}
