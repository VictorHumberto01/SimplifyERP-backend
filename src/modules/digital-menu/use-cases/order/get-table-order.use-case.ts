import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { inject, injectable } from "tsyringe";
import { Table } from "../../entities/table";
import { IOrderRepository } from "../../repositories/order-repository";

/** Acompanhamento do pedido pelo cliente: só enxerga pedidos da própria mesa. */
@injectable()
export class GetTableOrderUseCase {
  constructor(@inject("orderRepository") private readonly orderRepository: IOrderRepository) {}

  async execute(table: Table, orderId: string) {
    const order = await this.orderRepository.getById(orderId);
    if (!order || order.tableId !== table.id) {
      throw new ResourceNotFoundError("Pedido não encontrado.");
    }
    return { order };
  }
}
