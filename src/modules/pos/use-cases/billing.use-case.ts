import { BadRequestError } from "@/core/errors/bad-request.error";
import { toBusinessDate } from "@/core/utils/business-date";
import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { ProductCatalogGateway } from "@/modules/inventory/contracts/product-catalog-gateway";
import { ModuleKey, PaymentMethod, TabStatus } from "@prisma/client";
import { inject, injectable } from "tsyringe";
import { IPosContext } from "../dtos/pos.dto";
import { IDailyClosingRepository } from "../repositories/cash-repositories";
import { ITabRepository } from "../repositories/tab-repository";
import { CashRegisterUseCase } from "./cash-register.use-case";

const hourFormatter = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" });

/**
 * Faturamento do dia: vendas brutas, descontos, líquido, CMV (custo médio do
 * Estoque no momento da venda), lucro bruto, margem e as quebras por forma de
 * pagamento, terminal, produto e hora. "Fechar o dia" congela esse relatório.
 */
@injectable()
export class BillingUseCase {
  constructor(
    @inject("tabRepository") private readonly tabs: ITabRepository,
    @inject("dailyClosingRepository") private readonly closings: IDailyClosingRepository,
    @inject(CashRegisterUseCase) private readonly cash: CashRegisterUseCase,
    @inject(CoreGateway) private readonly coreGateway: CoreGateway,
    @inject(ProductCatalogGateway) private readonly productCatalog: ProductCatalogGateway,
  ) {}

  async report(context: IPosContext, businessDate = toBusinessDate()) {
    const tabs = await this.tabs.listByBusinessDate(context.establishmentId, businessDate);
    const closed = tabs.filter((t) => t.status === TabStatus.CLOSED);
    const canceled = tabs.filter((t) => t.status === TabStatus.CANCELED);

    const grossCents = closed.reduce((s, t) => s + t.subtotalCents, 0);
    const discountCents = closed.reduce((s, t) => s + t.discountCents, 0);
    const netCents = closed.reduce((s, t) => s + t.totalCents, 0);

    const byMethod = Object.fromEntries(Object.values(PaymentMethod).map((m) => [m, 0])) as Record<PaymentMethod, number>;
    let changeCents = 0;
    for (const tab of closed) {
      for (const p of tab.payments) {
        byMethod[p.method] += p.amount.cents;
        changeCents += p.change.cents;
      }
    }

    // CMV só existe com o Estoque ativo (custo médio gravado na baixa de cada venda).
    const inventoryActive = await this.coreGateway.isModuleEnabled(context.tenantId, ModuleKey.INVENTORY);
    const cost = inventoryActive
      ? await this.productCatalog.costOfSales(
          context.establishmentId,
          closed.map((t) => t.id),
        )
      : null;
    // Linhas sem custo conhecido (itens avulsos/cardápio): o lucro delas não entra na conta.
    let untrackedRevenueCents = 0;

    const items = new Map<string, { key: string; name: string; productId: string | null; quantity: number; revenueCents: number }>();
    const byWorkstation = new Map<string, { workstationId: string | null; salesCount: number; netCents: number; costCents: number }>();
    const byHour = new Map<number, { hour: number; salesCount: number; netCents: number }>();

    for (const tab of closed) {
      for (const item of tab.items) {
        if (!item.productId) untrackedRevenueCents += item.subtotalCents;
        const key = item.productId ?? item.menuItemId ?? `avulso:${item.name.toLowerCase()}`;
        const entry = items.get(key) ?? { key, name: item.name, productId: item.productId, quantity: 0, revenueCents: 0 };
        entry.quantity += item.quantity;
        entry.revenueCents += item.subtotalCents;
        items.set(key, entry);
      }

      const wsKey = tab.workstationId ?? "";
      const ws = byWorkstation.get(wsKey) ?? { workstationId: tab.workstationId, salesCount: 0, netCents: 0, costCents: 0 };
      ws.salesCount += 1;
      ws.netCents += tab.totalCents;
      ws.costCents += cost?.bySale[tab.id] ?? 0;
      byWorkstation.set(wsKey, ws);

      const hour = Number(hourFormatter.format(tab.closedAt ?? tab.openedAt));
      const h = byHour.get(hour) ?? { hour, salesCount: 0, netCents: 0 };
      h.salesCount += 1;
      h.netCents += tab.totalCents;
      byHour.set(hour, h);
    }

    const costCents = cost?.totalCostCents ?? null;
    const grossProfitCents = costCents == null ? null : netCents - costCents;
    const sessions = await this.cash.listByDate(context, businessDate);

    return {
      businessDate,
      salesCount: closed.length,
      openCount: tabs.filter((t) => t.status === TabStatus.OPEN).length,
      canceledCount: canceled.length,
      canceledCents: canceled.reduce((s, t) => s + t.totalCents, 0),
      grossCents,
      discountCents,
      netCents,
      averageTicketCents: closed.length ? Math.round(netCents / closed.length) : 0,
      changeCents,
      byMethod,
      inventoryActive,
      costCents,
      itemsWithoutCost: cost?.itemsWithoutCost ?? 0,
      untrackedRevenueCents,
      grossProfitCents,
      marginPercent: grossProfitCents == null || netCents === 0 ? null : Math.round((grossProfitCents / netCents) * 1000) / 10,
      byWorkstation: [...byWorkstation.values()].sort((a, b) => b.netCents - a.netCents),
      byHour: [...byHour.values()].sort((a, b) => a.hour - b.hour),
      topItems: [...items.values()].sort((a, b) => b.revenueCents - a.revenueCents).slice(0, 15),
      cashSessions: sessions,
      closing: await this.closings.get(context.establishmentId, businessDate),
    };
  }

  /**
   * Fecha o dia: congela o faturamento. Exige os caixas do dia (e anteriores)
   * fechados. Pode ser refeito (ex.: venda finalizada depois), sobrescrevendo.
   */
  async closeDay(context: IPosContext, businessDate: string, closedById: string, snapshot: (report: Awaited<ReturnType<BillingUseCase["report"]>>) => unknown) {
    if (businessDate > toBusinessDate()) throw new BadRequestError("Não é possível fechar um dia que ainda não começou.");
    const open = (await this.cash.listOpen(context.establishmentId)).filter((s) => s.businessDate <= businessDate);
    if (open.length > 0) throw new BadRequestError("Feche todos os caixas abertos antes de fechar o dia.");
    const report = await this.report(context, businessDate);
    if (report.openCount > 0) throw new BadRequestError("Há vendas abertas neste dia: finalize ou cancele antes de fechar.");
    return this.closings.upsert({
      tenantId: context.tenantId,
      establishmentId: context.establishmentId,
      businessDate,
      snapshot: snapshot(report),
      closedById,
    });
  }

  async listClosings(context: IPosContext) {
    return this.closings.list(context.establishmentId);
  }
}
