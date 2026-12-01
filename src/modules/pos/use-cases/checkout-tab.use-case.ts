import { DomainEvents } from "@/core/events/domain-events";
import { inject, injectable } from "tsyringe";
import { IPosContext, IRegisterPaymentDto, ISetDiscountDto } from "../dtos/pos.dto";
import { Discount } from "../entities/value-objects/discount";
import { ITabRepository } from "../repositories/tab-repository";
import { GetTabUseCase } from "./get-tab.use-case";

/** Desconto, pagamentos, fechamento e cancelamento da comanda. */
@injectable()
export class CheckoutTabUseCase {
  constructor(
    @inject("tabRepository") private readonly tabRepository: ITabRepository,
    @inject(GetTabUseCase) private readonly getTab: GetTabUseCase,
  ) {}

  private async persist(tabId: string, save: () => Promise<unknown>) {
    await save();
    DomainEvents.dispatchEventsForAggregate(tabId);
  }

  async setDiscount(context: IPosContext, tabId: string, data: ISetDiscountDto) {
    const { tab } = await this.getTab.execute(context, tabId);
    tab.setDiscount(data.type && data.value ? Discount.create(data.type, data.value) : null);
    await this.tabRepository.save(tab);
    return { tab };
  }

  async registerPayment(context: IPosContext, tabId: string, data: IRegisterPaymentDto, createdById: string, cashSessionId: string) {
    const { tab } = await this.getTab.execute(context, tabId);
    tab.claimBy(context.workstationId);
    const payment = tab.registerPayment({ ...data, createdById, cashSessionId });
    await this.persist(tab.id, () => this.tabRepository.save(tab));
    return { tab, payment };
  }

  async removePayment(context: IPosContext, tabId: string, paymentId: string) {
    const { tab } = await this.getTab.execute(context, tabId);
    tab.removePayment(paymentId);
    await this.tabRepository.save(tab);
    return { tab };
  }

  async close(context: IPosContext, tabId: string, closedById: string) {
    const { tab } = await this.getTab.execute(context, tabId);
    tab.claimBy(context.workstationId);
    tab.close(closedById);
    await this.persist(tab.id, () => this.tabRepository.save(tab));
    return { tab };
  }

  async cancel(context: IPosContext, tabId: string, reason: string, closedById: string) {
    const { tab } = await this.getTab.execute(context, tabId);
    tab.cancel(reason, closedById);
    await this.tabRepository.save(tab);
    return { tab };
  }
}
