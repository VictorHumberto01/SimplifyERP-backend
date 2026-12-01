import { ICashSessionView } from "@/modules/pos/use-cases/cash-register.use-case";
import { BillingUseCase } from "@/modules/pos/use-cases/billing.use-case";

type Names = Record<string, string>;
type Report = Awaited<ReturnType<BillingUseCase["report"]>>;

const workstationName = (id: string | null, names: Names) => (id ? (names[id] ?? "Terminal removido") : "Painel");

export class CashPresenter {
  /**
   * `blind`: fechamento às cegas — enquanto o turno está aberto, o operador não
   * vê quanto o sistema espera na gaveta (só o dono vê).
   */
  static toHttp({ session, paymentsByMethod, expected }: ICashSessionView, names: Names, blind = false) {
    const hide = blind && session.isOpen;
    return {
      id: session.id,
      workstationId: session.workstationId,
      workstationName: workstationName(session.workstationId, names),
      businessDate: session.businessDate,
      status: session.status,
      openingFloatCents: session.openingFloatCents,
      suppliesCents: session.suppliesCents,
      withdrawalsCents: session.withdrawalsCents,
      paymentsByMethod: hide ? null : paymentsByMethod,
      expected: hide ? null : expected,
      counted: session.counted,
      differenceCents: session.differenceCents,
      closingNotes: session.closingNotes,
      movements: session.movements.map((m) => ({
        id: m.id,
        type: m.type,
        amountCents: m.amountCents,
        reason: m.reason,
        authorized: Boolean(m.authorizedById),
        createdAt: m.createdAt,
      })),
      openedAt: session.openedAt,
      closedAt: session.closedAt,
    };
  }

  static report({ cashSessions, byWorkstation, closing, ...report }: Report, names: Names) {
    return {
      ...report,
      byWorkstation: byWorkstation.map((w) => ({ ...w, name: workstationName(w.workstationId, names) })),
      cashSessions: cashSessions.map((s) => CashPresenter.toHttp(s, names)),
      closing: closing ? { id: closing.id, closedAt: closing.closedAt, closedById: closing.closedById } : null,
    };
  }
}
