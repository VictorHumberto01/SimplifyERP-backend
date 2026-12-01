import { InventoryCount, InventoryCountStatus } from "../entities/inventory-count";
import { PurchaseEntry, PurchaseEntryStatus } from "../entities/purchase-entry";
import { Supplier } from "../entities/supplier";

export interface ISupplierRepository {
  list(establishmentId: string): Promise<Supplier[]>;
  getById(id: string): Promise<Supplier | null>;
  save(supplier: Supplier): Promise<Supplier>;
}

export interface IPurchaseEntryRepository {
  list(establishmentId: string, status?: PurchaseEntryStatus): Promise<PurchaseEntry[]>;
  getById(id: string): Promise<PurchaseEntry | null>;
  save(entry: PurchaseEntry): Promise<PurchaseEntry>;
}

export interface IInventoryCountRepository {
  list(establishmentId: string, status?: InventoryCountStatus): Promise<InventoryCount[]>;
  getById(id: string): Promise<InventoryCount | null>;
  save(count: InventoryCount): Promise<InventoryCount>;
}
