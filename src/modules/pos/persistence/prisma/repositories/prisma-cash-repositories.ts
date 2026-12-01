import { PrismaDatabaseSingleton } from "@/infra/database/prisma";
import { PaymentMethod, Prisma } from "@prisma/client";
import { injectable } from "tsyringe";
import { AmountsByMethod, CashSession, CashSessionStatus } from "@/modules/pos/entities/cash-session";
import {
  ICashSessionRepository,
  IDailyClosingRecord,
  IDailyClosingRepository,
} from "@/modules/pos/repositories/cash-repositories";

const include = { movements: { orderBy: { createdAt: "asc" } } } satisfies Prisma.CashSessionInclude;
type SessionRecord = Prisma.CashSessionGetPayload<{ include: typeof include }>;

function toDomain(r: SessionRecord) {
  return CashSession.restore(
    {
      tenantId: r.tenantId,
      establishmentId: r.establishmentId,
      workstationId: r.workstationId,
      businessDate: r.businessDate,
      status: r.status,
      openingFloatCents: r.openingFloatCents,
      openedById: r.openedById,
      closedById: r.closedById,
      counted: (r.countedJson as AmountsByMethod | null) ?? null,
      expected: (r.expectedJson as AmountsByMethod | null) ?? null,
      differenceCents: r.differenceCents,
      closingNotes: r.closingNotes,
      openedAt: r.openedAt,
      closedAt: r.closedAt,
      movements: r.movements.map(({ id, type, amountCents, reason, createdById, authorizedById, createdAt }) => ({
        id,
        type,
        amountCents,
        reason,
        createdById,
        authorizedById,
        createdAt,
      })),
    },
    r.id,
  );
}

@injectable()
export class PrismaCashSessionRepository implements ICashSessionRepository {
  private prisma = PrismaDatabaseSingleton.getInstance();

  async findOpen(establishmentId: string, workstationId: string | null) {
    const r = await this.prisma.cashSession.findFirst({
      where: { establishmentId, workstationId, status: CashSessionStatus.OPEN },
      include,
      orderBy: { openedAt: "desc" },
    });
    return r ? toDomain(r) : null;
  }

  async getById(id: string) {
    const r = await this.prisma.cashSession.findUnique({ where: { id }, include });
    return r ? toDomain(r) : null;
  }

  async listOpen(establishmentId: string) {
    const records = await this.prisma.cashSession.findMany({ where: { establishmentId, status: CashSessionStatus.OPEN }, include });
    return records.map(toDomain);
  }

  async listByBusinessDate(establishmentId: string, businessDate: string) {
    const records = await this.prisma.cashSession.findMany({ where: { establishmentId, businessDate }, include, orderBy: { openedAt: "asc" } });
    return records.map(toDomain);
  }

  async save(session: CashSession) {
    const data = {
      tenantId: session.tenantId,
      establishmentId: session.establishmentId,
      workstationId: session.workstationId,
      businessDate: session.businessDate,
      status: session.status,
      openingFloatCents: session.openingFloatCents,
      openedById: session.openedById,
      closedById: session.closedById,
      countedJson: (session.counted ?? Prisma.JsonNull) as Prisma.InputJsonValue,
      expectedJson: (session.expected ?? Prisma.JsonNull) as Prisma.InputJsonValue,
      differenceCents: session.differenceCents,
      closingNotes: session.closingNotes,
      openedAt: session.openedAt,
      closedAt: session.closedAt,
    };
    await this.prisma.$transaction(async (tx) => {
      await tx.cashSession.upsert({ where: { id: session.id }, update: data, create: { id: session.id, ...data } });
      if (session.movements.length > 0) {
        await tx.cashMovement.createMany({
          data: session.movements.map((m) => ({ ...m, sessionId: session.id })),
          skipDuplicates: true,
        });
      }
    });
    return session;
  }

  async paymentsByMethod(sessionId: string) {
    const rows = await this.prisma.tabPayment.groupBy({ by: ["method"], where: { cashSessionId: sessionId }, _sum: { amountCents: true } });
    return Object.fromEntries(rows.map((r) => [r.method, r._sum.amountCents ?? 0])) as Partial<Record<PaymentMethod, number>>;
  }

  async hasOpenSalesWithPayments(sessionId: string) {
    return (await this.prisma.tabPayment.count({ where: { cashSessionId: sessionId, tab: { status: "OPEN" } } })) > 0;
  }
}

@injectable()
export class PrismaDailyClosingRepository implements IDailyClosingRepository {
  private prisma = PrismaDatabaseSingleton.getInstance();

  async upsert(data: { tenantId: string; establishmentId: string; businessDate: string; snapshot: unknown; closedById: string | null }) {
    const snapshot = data.snapshot as Prisma.InputJsonValue;
    return this.prisma.dailyClosing.upsert({
      where: { establishmentId_businessDate: { establishmentId: data.establishmentId, businessDate: data.businessDate } },
      update: { snapshot, closedById: data.closedById, closedAt: new Date() },
      create: { ...data, snapshot },
    }) as Promise<IDailyClosingRecord>;
  }

  async get(establishmentId: string, businessDate: string) {
    return this.prisma.dailyClosing.findUnique({
      where: { establishmentId_businessDate: { establishmentId, businessDate } },
    }) as Promise<IDailyClosingRecord | null>;
  }

  async list(establishmentId: string, limit = 60) {
    return this.prisma.dailyClosing.findMany({ where: { establishmentId }, orderBy: { businessDate: "desc" }, take: limit }) as Promise<
      IDailyClosingRecord[]
    >;
  }
}
