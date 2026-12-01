import { inject, injectable } from "tsyringe";
import { IEstablishmentContext } from "../../dtos/digital-menu.dto";
import { ACTIVE_ORDER_STATUSES } from "../../entities/value-objects/order-status";
import { IOrderRepository } from "../../repositories/order-repository";

@injectable()
export class ListActiveOrdersUseCase {
  constructor(@inject("orderRepository") private readonly orderRepository: IOrderRepository) {}

  async execute(context: IEstablishmentContext) {
    const orders = await this.orderRepository.listByEstablishment(context.establishmentId, ACTIVE_ORDER_STATUSES);
    return { orders };
  }
}
