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
    const tabs = await this.tabRepository.listByBusinessDate(context.establishmentId, businessDate);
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
      closedTabs: closed,
    };
  }
}
