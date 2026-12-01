import { InventoryCount } from "@/modules/inventory/entities/inventory-count";
import { PurchaseEntry } from "@/modules/inventory/entities/purchase-entry";
import { Supplier } from "@/modules/inventory/entities/supplier";

export class ProcurementPresenter {
  static supplier(s: Supplier) {
    return {
      id: s.id,
      name: s.name,
      document: s.document,
      contactName: s.contactName,
      email: s.email,
      phone: s.phone,
      notes: s.notes,
      active: s.active,
    };
  }

  static purchase(e: PurchaseEntry) {
    return {
      id: e.id,
      supplierId: e.supplierId,
      documentNumber: e.documentNumber,
      issuedAt: e.issuedAt,
      status: e.status,
      notes: e.notes,
      items: e.items,
      totalCents: e.totalCents,
      createdAt: e.createdAt,
      postedAt: e.postedAt,
    };
  }

  static count(c: InventoryCount) {
    const counted = c.countedItems;
    return {
      id: c.id,
      status: c.status,
      notes: c.notes,
      items: c.items,
      totalItems: c.items.length,
      countedItems: counted.length,
      differences: counted.filter((i) => i.expectedQuantity !== null && i.countedQuantity !== i.expectedQuantity).length,
      createdAt: c.createdAt,
      finishedAt: c.finishedAt,
    };
  }
}
