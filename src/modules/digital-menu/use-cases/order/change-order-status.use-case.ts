import { DomainEvents } from "@/core/events/domain-events";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { inject, injectable } from "tsyringe";
import { IEstablishmentContext } from "../../dtos/digital-menu.dto";
import { OrderStatus } from "../../entities/value-objects/order-status";
import { IOrderRepository } from "../../repositories/order-repository";

@injectable()
export class ChangeOrderStatusUseCase {
  constructor(@inject("orderRepository") private readonly orderRepository: IOrderRepository) {}

  async execute(context: IEstablishmentContext, orderId: string, status: OrderStatus) {
    const order = await this.orderRepository.getById(orderId);
    if (!order || order.establishmentId !== context.establishmentId) {
      throw new ResourceNotFoundError("Pedido não encontrado.");
    }

    order.changeStatus(status);
    await this.orderRepository.save(order);
    DomainEvents.dispatchEventsForAggregate(order.id);

    return { order };
  }
}
