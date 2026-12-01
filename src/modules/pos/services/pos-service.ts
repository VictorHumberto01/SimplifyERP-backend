import { BadRequestError } from "@/core/errors/bad-request.error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { IRealtimeBroker, RealtimeListener } from "@/core/realtime/realtime-broker";
import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { IRequester } from "@/modules/core/contracts/requester";
import { inject, injectable } from "tsyringe";
import {
  IAddTabItemDto,
  ICancelTabDto,
  IOpenTabDto,
  IPosContext,
  IRefundPaymentDto,
  IRegisterPaymentDto,
  ISetDiscountDto,
} from "../dtos/pos.dto";
import { authorizeSensitive } from "./authorize-sensitive";
import { CashRegisterUseCase } from "../use-cases/cash-register.use-case";
import { CheckoutTabUseCase } from "../use-cases/checkout-tab.use-case";
import { DailySummaryUseCase } from "../use-cases/daily-summary.use-case";
import { GetTabUseCase } from "../use-cases/get-tab.use-case";
import { ManageTabItemsUseCase } from "../use-cases/manage-tab-items.use-case";
import { OpenTabUseCase } from "../use-cases/open-tab.use-case";
import { ITabRepository } from "../repositories/tab-repository";
import { SaleCatalog } from "../use-cases/sale-catalog";

export function posChannel(establishmentId: string) {
  return `pos:${establishmentId}`;
}

/**
 * Orquestra o PDV: resolve o estabelecimento de quem chama, aplica permissões e
 * avisa as telas abertas (SSE) quando uma comanda muda.
 */
@injectable()
export class PosService {
  constructor(
    @inject(CoreGateway) private readonly coreGateway: CoreGateway,
    @inject(SaleCatalog) private readonly saleCatalog: SaleCatalog,
    @inject("tabRepository") private readonly tabRepository: ITabRepository,
    @inject(GetTabUseCase) private readonly getTab: GetTabUseCase,
    @inject(OpenTabUseCase) private readonly openTab: OpenTabUseCase,
    @inject(ManageTabItemsUseCase) private readonly items: ManageTabItemsUseCase,
    @inject(CheckoutTabUseCase) private readonly checkout: CheckoutTabUseCase,
    @inject(DailySummaryUseCase) private readonly dailySummary: DailySummaryUseCase,
    @inject(CashRegisterUseCase) private readonly cash: CashRegisterUseCase,
    @inject("realtimeBroker") private readonly realtimeBroker: IRealtimeBroker,
  ) {}

  async resolve(requester: IRequester): Promise<IPosContext> {
    if (!requester.tenantId) throw new BadRequestError("Esta conta não está associada a um estabelecimento.");
    const establishment = await this.coreGateway.getPrimaryEstablishment(requester.tenantId);
    if (!establishment) throw new ResourceNotFoundError("Estabelecimento não encontrado.");
    return { tenantId: requester.tenantId, establishmentId: establishment.id, workstationId: requester.workstationId };
  }

  /** Nomes dos terminais, para o painel mostrar de qual caixa é cada venda. */
  async workstationNames(requester: IRequester) {
    return requester.tenantId ? this.coreGateway.listWorkstationNames(requester.tenantId) : {};
  }

  /** Avisa as telas do PDV; falha de realtime nunca derruba a operação de caixa. */
  async notify(establishmentId: string, tabId: string) {
    await this.realtimeBroker.publish(posChannel(establishmentId), { type: "tab.updated", tabId }).catch(() => undefined);
  }

  private async mutate<T extends { tab: { id: string; establishmentId: string } }>(work: Promise<T>): Promise<T> {
    const result = await work;
    await this.notify(result.tab.establishmentId, result.tab.id);
    return result;
  }

  async listOpen(requester: IRequester) {
    const context = await this.resolve(requester);
    const tabs = await this.tabRepository.listOpen(context.establishmentId);
    return { tabs: tabs.filter((tab) => tab.isVisibleTo(context.workstationId)) };
  }

  async get(requester: IRequester, tabId: string) {
    return this.getTab.execute(await this.resolve(requester), tabId);
  }

  async catalog(requester: IRequester) {
    return this.saleCatalog.list(await this.resolve(requester));
  }

  async open(requester: IRequester, data: IOpenTabDto) {
    const context = await this.resolve(requester);
    return this.mutate(this.openTab.execute(context, { label: data.label, openedById: requester.accountId }));
  }

  async addItem(requester: IRequester, tabId: string, data: IAddTabItemDto) {
    return this.mutate(this.items.add(await this.resolve(requester), tabId, data));
  }

  async changeItemQuantity(requester: IRequester, tabId: string, itemId: string, quantity: number) {
    return this.mutate(this.items.changeQuantity(await this.resolve(requester), tabId, itemId, quantity));
  }

  async removeItem(requester: IRequester, tabId: string, itemId: string) {
    return this.mutate(this.items.remove(await this.resolve(requester), tabId, itemId));
  }

  async setDiscount(requester: IRequester, tabId: string, data: ISetDiscountDto) {
    return this.mutate(this.checkout.setDiscount(await this.resolve(requester), tabId, data));
  }

  /** Todo recebimento entra no caixa (turno) aberto do terminal. */
  async registerPayment(requester: IRequester, tabId: string, data: IRegisterPaymentDto) {
    const context = await this.resolve(requester);
    const session = await this.cash.requireOpen(context);
    return this.mutate(this.checkout.registerPayment(context, tabId, data, requester.accountId, session.id));
  }

  /** Estorno de pagamento: só com autorização do admin (é por onde some dinheiro do caixa). */
  async refundPayment(requester: IRequester, tabId: string, paymentId: string, data: IRefundPaymentDto = {}) {
    await authorizeSensitive(this.coreGateway, requester, data.adminPin, "O estorno");
    return this.mutate(this.checkout.removePayment(await this.resolve(requester), tabId, paymentId));
  }

  async close(requester: IRequester, tabId: string) {
    return this.mutate(this.checkout.close(await this.resolve(requester), tabId, requester.accountId));
  }

  /**
   * Cancelar venda é ação de gerência. O admin logado no painel cancela direto;
   * no terminal, o operador só cancela com o PIN do administrador (autorização
   * de supervisor), e o cancelamento fica registrado em nome de quem autorizou.
   */
  async cancel(requester: IRequester, tabId: string, data: ICancelTabDto) {
    const authorizedBy = await authorizeSensitive(this.coreGateway, requester, data.adminPin, "O cancelamento");
    return this.mutate(this.checkout.cancel(await this.resolve(requester), tabId, data.reason, authorizedBy));
  }

  async summary(requester: IRequester) {
    return this.dailySummary.execute(await this.resolve(requester));
  }

  async subscribe(requester: IRequester, listener: RealtimeListener) {
    const { establishmentId } = await this.resolve(requester);
    return this.realtimeBroker.subscribe(posChannel(establishmentId), listener);
  }
}
