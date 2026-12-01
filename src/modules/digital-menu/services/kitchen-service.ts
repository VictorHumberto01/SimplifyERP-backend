import { IRealtimeBroker, RealtimeListener } from "@/core/realtime/realtime-broker";
import { IRequester } from "@/modules/core/contracts/requester";
import { inject, injectable } from "tsyringe";
import { IKitchenSettingsDto } from "../dtos/digital-menu.dto";
import { kitchenChannel } from "../events/kitchen-realtime-handler";
import { OrderStatus } from "../entities/value-objects/order-status";
import { ChangeOrderStatusUseCase } from "../use-cases/order/change-order-status.use-case";
import { ListActiveOrdersUseCase } from "../use-cases/order/list-active-orders.use-case";
import { GetKitchenSettingsUseCase } from "../use-cases/kitchen/get-kitchen-settings.use-case";
import { UpdateKitchenSettingsUseCase } from "../use-cases/kitchen/update-kitchen-settings.use-case";
import { EstablishmentContextService } from "./establishment-context-service";

@injectable()
export class KitchenService {
  constructor(
    @inject(EstablishmentContextService) private readonly context: EstablishmentContextService,
    @inject(ListActiveOrdersUseCase) private readonly listActiveOrders: ListActiveOrdersUseCase,
    @inject(ChangeOrderStatusUseCase) private readonly changeOrderStatus: ChangeOrderStatusUseCase,
    @inject(GetKitchenSettingsUseCase) private readonly getKitchenSettings: GetKitchenSettingsUseCase,
    @inject(UpdateKitchenSettingsUseCase) private readonly updateKitchenSettings: UpdateKitchenSettingsUseCase,
    @inject("realtimeBroker") private readonly realtimeBroker: IRealtimeBroker,
  ) {}

  /** Board completo: pedidos em andamento + limites de tempo, numa chamada só. */
  async board(requester: IRequester) {
    const context = await this.context.resolve(requester);
    const [{ orders }, { settings }] = await Promise.all([
      this.listActiveOrders.execute(context),
      this.getKitchenSettings.execute(context),
    ]);
    return { orders, settings };
  }

  // Dono e operadores movem pedidos no kanban.
  async changeStatus(requester: IRequester, orderId: string, status: OrderStatus) {
    return this.changeOrderStatus.execute(await this.context.resolve(requester), orderId, status);
  }

  async getSettings(requester: IRequester) {
    return this.getKitchenSettings.execute(await this.context.resolve(requester));
  }

  async updateSettings(requester: IRequester, data: IKitchenSettingsDto) {
    return this.updateKitchenSettings.execute(await this.context.resolveAsManager(requester), data);
  }

  async subscribe(requester: IRequester, listener: RealtimeListener) {
    const { establishmentId } = await this.context.resolve(requester);
    return this.realtimeBroker.subscribe(kitchenChannel(establishmentId), listener);
  }
}
