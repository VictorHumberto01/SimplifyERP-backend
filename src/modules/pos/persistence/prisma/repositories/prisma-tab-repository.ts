import { PrismaDatabaseSingleton } from "@/infra/database/prisma";
import { Prisma } from "@prisma/client";
import { injectable } from "tsyringe";
import { Tab, TabStatus } from "@/modules/pos/entities/tab";
import { TabItem, TabItemSource } from "@/modules/pos/entities/tab-item";
import { TabPayment } from "@/modules/pos/entities/tab-payment";
import { Discount } from "@/modules/pos/entities/value-objects/discount";
import { Money } from "@/modules/pos/entities/value-objects/money";
import { ITabRepository } from "@/modules/pos/repositories/tab-repository";

const include = {
  items: { orderBy: { createdAt: "asc" } },
  payments: { orderBy: { createdAt: "asc" } },
} satisfies Prisma.TabInclude;
type TabRecord = Prisma.TabGetPayload<{ include: typeof include }>;

function toDomain(record: TabRecord): Tab {
  return Tab.restore(
    {
      tenantId: record.tenantId,
      establishmentId: record.establishmentId,
      businessDate: record.businessDate,
      number: record.number,
      label: record.label,
      tableId: record.tableId,
      workstationId: record.workstationId,
      status: record.status,
      discount:
        record.discountType && record.discountValue ? Discount.create(record.discountType, record.discountValue) : null,
      openedById: record.openedById,
      closedById: record.closedById,
      cancelReason: record.cancelReason,
      openedAt: record.openedAt,
      closedAt: record.closedAt,
      canceledAt: record.canceledAt,
      updatedAt: record.updatedAt,
      items: record.items.map((item) =>
        TabItem.create(
          {
            menuItemId: item.menuItemId,
            productId: item.productId,
            name: item.name,
            unitPrice: Money.fromCents(item.unitPriceCents),
            quantity: item.quantity,
            notes: item.notes,
            source: item.source as TabItemSource,
            orderId: item.orderId,
            orderNumber: item.orderNumber,
            createdAt: item.createdAt,
          },
          item.id,
        ),
      ),
      payments: record.payments.map((payment) =>
        TabPayment.create(
          {
            method: payment.method,
            amount: Money.fromCents(payment.amountCents),
            received: payment.receivedCents != null ? Money.fromCents(payment.receivedCents) : null,
            change: Money.fromCents(payment.changeCents),
            createdById: payment.createdById,
            cashSessionId: payment.cashSessionId,
            createdAt: payment.createdAt,
          },
          payment.id,
        ),
      ),
    },
    record.id,
  );
}

@injectable()
export class PrismaTabRepository implements ITabRepository {
  private prisma = PrismaDatabaseSingleton.getInstance();

  async getById(id: string) {
    const record = await this.prisma.tab.findUnique({ where: { id }, include });
    return record ? toDomain(record) : null;
  }

  async listOpen(establishmentId: string) {
    const records = await this.prisma.tab.findMany({
      where: { establishmentId, status: TabStatus.OPEN },
      include,
      orderBy: { openedAt: "asc" },
    });
    return records.map(toDomain);
  }

  async listByBusinessDate(establishmentId: string, businessDate: string, status?: TabStatus) {
    const records = await this.prisma.tab.findMany({
      where: { establishmentId, businessDate, ...(status ? { status } : {}) },
      include,
      orderBy: { openedAt: "asc" },
    });
    return records.map(toDomain);
  }

  async findOpenByTable(establishmentId: string, tableId: string) {
    const record = await this.prisma.tab.findFirst({
      where: { establishmentId, tableId, status: TabStatus.OPEN },
      include,
      orderBy: { openedAt: "asc" },
    });
    return record ? toDomain(record) : null;
  }

  async nextNumber(establishmentId: string, businessDate: string) {
    const counter = await this.prisma.tabCounter.upsert({
      where: { establishmentId_businessDate: { establishmentId, businessDate } },
      update: { lastNumber: { increment: 1 } },
      create: { establishmentId, businessDate, lastNumber: 1 },
    });
    return counter.lastNumber;
  }

  async save(tab: Tab) {
    const data = {
      tenantId: tab.tenantId,
      establishmentId: tab.establishmentId,
      businessDate: tab.businessDate,
      number: tab.number,
      label: tab.label,
      tableId: tab.tableId,
      workstationId: tab.workstationId,
      status: tab.status,
      discountType: tab.discount?.type ?? null,
      discountValue: tab.discount?.value ?? null,
      subtotalCents: tab.subtotalCents,
      totalCents: tab.totalCents,
      openedById: tab.openedById,
      closedById: tab.closedById,
      cancelReason: tab.cancelReason,
      openedAt: tab.openedAt,
      closedAt: tab.closedAt,
      canceledAt: tab.canceledAt,
    };
    const items = tab.items.map((item) => ({
      id: item.id,
      tabId: tab.id,
      menuItemId: item.menuItemId,
      productId: item.productId,
      name: item.name,
      unitPriceCents: item.unitPrice.cents,
      quantity: item.quantity,
      notes: item.notes,
      source: item.source,
      orderId: item.orderId,
      orderNumber: item.orderNumber,
      createdAt: item.createdAt,
    }));
    const payments = tab.payments.map((payment) => ({
      id: payment.id,
      tabId: tab.id,
      method: payment.method,
      amountCents: payment.amount.cents,
      receivedCents: payment.received?.cents ?? null,
      changeCents: payment.change.cents,
      createdById: payment.createdById,
      cashSessionId: payment.cashSessionId,
      createdAt: payment.createdAt,
    }));

    await this.prisma.$transaction(async (tx) => {
      await tx.tab.upsert({ where: { id: tab.id }, update: data, create: { id: tab.id, ...data } });
      await tx.tabItem.deleteMany({ where: { tabId: tab.id, id: { notIn: items.map((i) => i.id) } } });
      for (const item of items) await tx.tabItem.upsert({ where: { id: item.id }, update: item, create: item });
      await tx.tabPayment.deleteMany({ where: { tabId: tab.id, id: { notIn: payments.map((p) => p.id) } } });
      // Pagamentos são imutáveis: só criamos os novos.
      if (payments.length > 0) await tx.tabPayment.createMany({ data: payments, skipDuplicates: true });
    });

    return tab;
  }
}
