import { PrismaDatabaseSingleton } from "@/infra/database/prisma";
import { Prisma } from "@prisma/client";
import { injectable } from "tsyringe";
import { InventoryCount, InventoryCountStatus } from "@/modules/inventory/entities/inventory-count";
import { PurchaseEntry, PurchaseEntryStatus } from "@/modules/inventory/entities/purchase-entry";
import { Supplier } from "@/modules/inventory/entities/supplier";
import {
  IInventoryCountRepository,
  IPurchaseEntryRepository,
  ISupplierRepository,
} from "@/modules/inventory/repositories/procurement-repositories";

@injectable()
export class PrismaSupplierRepository implements ISupplierRepository {
  private prisma = PrismaDatabaseSingleton.getInstance();

  async list(establishmentId: string) {
    const records = await this.prisma.supplier.findMany({ where: { establishmentId, deletedAt: null }, orderBy: { name: "asc" } });
    return records.map((r) => Supplier.create(r, r.id));
  }

  async getById(id: string) {
    const r = await this.prisma.supplier.findFirst({ where: { id, deletedAt: null } });
    return r ? Supplier.create(r, r.id) : null;
  }

  async save(supplier: Supplier) {
    const data = {
      tenantId: supplier.tenantId,
      establishmentId: supplier.establishmentId,
      name: supplier.name,
      document: supplier.document,
      contactName: supplier.contactName,
      email: supplier.email,
      phone: supplier.phone,
      notes: supplier.notes,
      active: supplier.active,
      deletedAt: supplier.deletedAt,
    };
    await this.prisma.supplier.upsert({ where: { id: supplier.id }, update: data, create: { id: supplier.id, ...data } });
    return supplier;
  }
}

const purchaseInclude = { items: true } satisfies Prisma.PurchaseEntryInclude;

@injectable()
export class PrismaPurchaseEntryRepository implements IPurchaseEntryRepository {
  private prisma = PrismaDatabaseSingleton.getInstance();

  private toDomain(r: Prisma.PurchaseEntryGetPayload<{ include: typeof purchaseInclude }>) {
    return PurchaseEntry.create(
      { ...r, items: r.items.map(({ id, productId, quantity, unitCostCents }) => ({ id, productId, quantity, unitCostCents })) },
      r.id,
    );
  }

  async list(establishmentId: string, status?: PurchaseEntryStatus) {
    const records = await this.prisma.purchaseEntry.findMany({
      where: { establishmentId, ...(status ? { status } : {}) },
      include: purchaseInclude,
      orderBy: { createdAt: "desc" },
      take: 300,
    });
    return records.map((r) => this.toDomain(r));
  }

  async getById(id: string) {
    const r = await this.prisma.purchaseEntry.findUnique({ where: { id }, include: purchaseInclude });
    return r ? this.toDomain(r) : null;
  }

  async save(entry: PurchaseEntry) {
    const data = {
      tenantId: entry.tenantId,
      establishmentId: entry.establishmentId,
      supplierId: entry.supplierId,
      documentNumber: entry.documentNumber,
      issuedAt: entry.issuedAt,
      status: entry.status,
      notes: entry.notes,
      totalCents: entry.totalCents,
      createdById: entry.createdById,
      postedById: entry.postedById,
      postedAt: entry.postedAt,
    };
    await this.prisma.$transaction(async (tx) => {
      await tx.purchaseEntry.upsert({ where: { id: entry.id }, update: data, create: { id: entry.id, ...data } });
      await tx.purchaseEntryItem.deleteMany({ where: { entryId: entry.id } });
      if (entry.items.length > 0) {
        await tx.purchaseEntryItem.createMany({ data: entry.items.map((item) => ({ ...item, entryId: entry.id })) });
      }
    });
    return entry;
  }
}

const countInclude = { items: true } satisfies Prisma.InventoryCountInclude;

@injectable()
export class PrismaInventoryCountRepository implements IInventoryCountRepository {
  private prisma = PrismaDatabaseSingleton.getInstance();

  private toDomain(r: Prisma.InventoryCountGetPayload<{ include: typeof countInclude }>) {
    return InventoryCount.restore(
      {
        tenantId: r.tenantId,
        establishmentId: r.establishmentId,
        status: r.status,
        notes: r.notes,
        createdById: r.createdById,
        finishedById: r.finishedById,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        finishedAt: r.finishedAt,
        items: r.items.map(({ id, productId, expectedQuantity, countedQuantity }) => ({ id, productId, expectedQuantity, countedQuantity })),
      },
      r.id,
    );
  }

  async list(establishmentId: string, status?: InventoryCountStatus) {
    const records = await this.prisma.inventoryCount.findMany({
      where: { establishmentId, ...(status ? { status } : {}) },
      include: countInclude,
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return records.map((r) => this.toDomain(r));
  }

  async getById(id: string) {
    const r = await this.prisma.inventoryCount.findUnique({ where: { id }, include: countInclude });
    return r ? this.toDomain(r) : null;
  }

  async save(count: InventoryCount) {
    const data = {
      tenantId: count.tenantId,
      establishmentId: count.establishmentId,
      status: count.status,
      notes: count.notes,
      createdById: count.createdById,
      finishedById: count.finishedById,
      finishedAt: count.finishedAt,
    };
    await this.prisma.$transaction(async (tx) => {
      await tx.inventoryCount.upsert({ where: { id: count.id }, update: data, create: { id: count.id, ...data } });
      await tx.inventoryCountItem.deleteMany({ where: { countId: count.id } });
      await tx.inventoryCountItem.createMany({ data: count.items.map((item) => ({ ...item, countId: count.id })) });
    });
    return count;
  }
}
