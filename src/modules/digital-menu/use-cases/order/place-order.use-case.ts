import { BadRequestError } from "@/core/errors/bad-request.error";
import { DomainEvents } from "@/core/events/domain-events";
import { inject, injectable } from "tsyringe";
import { IPlaceOrderDto } from "../../dtos/digital-menu.dto";
import { Menu } from "../../entities/menu";
import { Order } from "../../entities/order";
import { OrderItem } from "../../entities/order-item";
import { Table } from "../../entities/table";
import { IOrderRepository } from "../../repositories/order-repository";
import { toBusinessDate } from "@/core/utils/business-date";

/**
 * Cliente envia o pedido pela mesa. Preço e nome vêm sempre do cardápio no
 * servidor — o que o celular manda é só "qual item e quantos".
 */
@injectable()
export class PlaceOrderUseCase {
  constructor(@inject("orderRepository") private readonly orderRepository: IOrderRepository) {}

  async execute({ table, menu }: { table: Table; menu: Menu }, data: IPlaceOrderDto) {
    if (!menu.isPublished) {
      throw new BadRequestError("O cardápio não está disponível para pedidos no momento.");
    }

    const items = data.items.map((line) => {
      const menuItem = menu.findItem(line.menuItemId);
      if (!menuItem) {
        throw new BadRequestError("Um dos itens do pedido não existe mais no cardápio. Atualize a página.");
      }
      if (!menuItem.available) {
        throw new BadRequestError(`"${menuItem.name}" está indisponível no momento.`);
      }
      return OrderItem.create({
        menuItemId: menuItem.id,
        name: menuItem.name,
        unitPrice: menuItem.price,
        quantity: line.quantity,
        notes: line.notes ?? null,
      });
    });

    const businessDate = toBusinessDate();
    const dailyNumber = await this.orderRepository.nextDailyNumber(table.establishmentId, businessDate);

    const order = Order.place({
      tenantId: table.tenantId,
      establishmentId: table.establishmentId,
      tableId: table.id,
      tableLabel: table.label,
      businessDate,
      dailyNumber,
      customerName: data.customerName,
      notes: data.notes,
      items,
    });

    await this.orderRepository.save(order);
    DomainEvents.dispatchEventsForAggregate(order.id);

    return { order };
  }
}
