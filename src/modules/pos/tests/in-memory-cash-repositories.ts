import { randomUUID } from "crypto";
import { PaymentMethod } from "@prisma/client";
import { CashSession } from "../entities/cash-session";
import { ICashSessionRepository, IDailyClosingRecord, IDailyClosingRepository } from "../repositories/cash-repositories";
import { InMemoryTabRepository } from "./in-memory-tab-repository";

export class InMemoryCashSessionRepository implements ICashSessionRepository {
  items: CashSession[] = [];
  constructor(private readonly tabs: InMemoryTabRepository) {}

  async findOpen(establishmentId: string, workstationId: string | null) {
    return this.items.find((s) => s.establishmentId === establishmentId && s.workstationId === workstationId && s.isOpen) ?? null;
  }
  async getById(id: string) {
    return this.items.find((s) => s.id === id) ?? null;
  }
  async listOpen(establishmentId: string) {
    return this.items.filter((s) => s.establishmentId === establishmentId && s.isOpen);
  }
  async listByBusinessDate(establishmentId: string, businessDate: string) {
    return this.items.filter((s) => s.establishmentId === establishmentId && s.businessDate === businessDate);
  }
  async save(session: CashSession) {
    const index = this.items.findIndex((s) => s.id === session.id);
    if (index === -1) this.items.push(session);
    else this.items[index] = session;
    return session;
  }
  async paymentsByMethod(sessionId: string) {
    const result: Partial<Record<PaymentMethod, number>> = {};
    for (const tab of this.tabs.items) {
      for (const p of tab.payments) {
        if (p.cashSessionId === sessionId) result[p.method] = (result[p.method] ?? 0) + p.amount.cents;
      }
    }
    return result;
  }
  async hasOpenSalesWithPayments(sessionId: string) {
    return this.tabs.items.some((t) => t.isOpen && t.payments.some((p) => p.cashSessionId === sessionId));
  }
}

export class InMemoryDailyClosingRepository implements IDailyClosingRepository {
  items: (IDailyClosingRecord & { establishmentId: string })[] = [];
  async upsert(data: { tenantId: string; establishmentId: string; businessDate: string; snapshot: unknown; closedById: string | null }) {
    const existing = this.items.find((c) => c.establishmentId === data.establishmentId && c.businessDate === data.businessDate);
    if (existing) Object.assign(existing, { snapshot: data.snapshot, closedById: data.closedById, closedAt: new Date() });
    else this.items.push({ id: randomUUID(), ...data, closedAt: new Date() });
    return this.items.find((c) => c.establishmentId === data.establishmentId && c.businessDate === data.businessDate)!;
  }
  async get(establishmentId: string, businessDate: string) {
    return this.items.find((c) => c.establishmentId === establishmentId && c.businessDate === businessDate) ?? null;
  }
  async list(establishmentId: string) {
    return this.items.filter((c) => c.establishmentId === establishmentId).sort((a, b) => b.businessDate.localeCompare(a.businessDate));
  }
}
