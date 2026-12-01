import { toBusinessDate } from "@/core/utils/business-date";
import { PaymentMethod, TabStatus } from "@prisma/client";
import { inject, injectable } from "tsyringe";
import { IPosContext } from "../dtos/pos.dto";
import { ITabRepository } from "../repositories/tab-repository";

/** Resumo do dia do caixa: vendido, ticket médio e quanto entrou em cada forma de pagamento. */
@injectable()
export class DailySummaryUseCase {
  constructor(@inject("tabRepository") private readonly tabRepository: ITabRepository) {}

  async execute(context: IPosContext, businessDate = toBusinessDate()) {
    // No terminal: só o movimento daquele caixa. No painel: tudo.
    const tabs = (await this.tabRepository.listByBusinessDate(context.establishmentId, businessDate)).filter((t) =>
      context.workstationId ? t.workstationId === context.workstationId : true,
    );
    const closed = tabs.filter((t) => t.status === TabStatus.CLOSED);

    const byMethod = Object.fromEntries(Object.values(PaymentMethod).map((m) => [m, 0])) as Record<PaymentMethod, number>;
    let changeCents = 0;
    for (const tab of closed) {
      for (const payment of tab.payments) {
        byMethod[payment.method] += payment.amount.cents;
        changeCents += payment.change.cents;
      }
    }

    const totalCents = closed.reduce((sum, t) => sum + t.totalCents, 0);

    // Fechamento por caixa (chave "" = vendas finalizadas pelo painel).
    const byWorkstation = new Map<string, { workstationId: string | null; closedCount: number; totalCents: number }>();
    for (const tab of closed) {
      const key = tab.workstationId ?? "";
      const entry = byWorkstation.get(key) ?? { workstationId: tab.workstationId, closedCount: 0, totalCents: 0 };
      entry.closedCount += 1;
      entry.totalCents += tab.totalCents;
      byWorkstation.set(key, entry);
    }

    return {
      businessDate,
      closedCount: closed.length,
      openCount: tabs.filter((t) => t.status === TabStatus.OPEN).length,
      canceledCount: tabs.filter((t) => t.status === TabStatus.CANCELED).length,
      totalCents,
      discountCents: closed.reduce((sum, t) => sum + t.discountCents, 0),
      averageTicketCents: closed.length ? Math.round(totalCents / closed.length) : 0,
      changeCents,
      byMethod,
      byWorkstation: [...byWorkstation.values()].sort((a, b) => b.totalCents - a.totalCents),
      closedTabs: closed,
    };
  }
}
