import { Order } from "../entities/order";
import { OrderStatus } from "../entities/value-objects/order-status";

export interface IOrderRepository {
  getById(id: string): Promise<Order | null>;
  listByEstablishment(establishmentId: string, statuses: OrderStatus[]): Promise<Order[]>;
  /** Próximo número do dia para o estabelecimento — incremento atômico. */
  nextDailyNumber(establishmentId: string, businessDate: string): Promise<number>;
  save(order: Order): Promise<Order>;
}
