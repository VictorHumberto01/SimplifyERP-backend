import { BaseEntity } from "@/core/entities/base-entity";
import { BadRequestError } from "@/core/errors/bad-request.error";
import { OrderPlaced } from "../events/order-placed.event";
import { OrderStatusChanged } from "../events/order-status-changed.event";
import { OrderItem } from "./order-item";
import { Price } from "./value-objects/price";
import { canTransition, ORDER_STATUS_LABELS, OrderStatus } from "./value-objects/order-status";

export interface IOrderProps {
  tenantId: string;
  establishmentId: string;
  tableId: string;
  tableLabel: string;
  businessDate: string;
  dailyNumber: number;
  status: OrderStatus;
  customerName: string | null;
  notes: string | null;
  items: OrderItem[];
  createdAt: Date;
  updatedAt: Date;
  preparingAt: Date | null;
  readyAt: Date | null;
  deliveredAt: Date | null;
  canceledAt: Date | null;
}

export interface IPlaceOrderProps {
  tenantId: string;
  establishmentId: string;
  tableId: string;
  tableLabel: string;
  businessDate: string;
  dailyNumber: number;
  customerName?: string | null;
  notes?: string | null;
  items: OrderItem[];
}

export const MAX_ORDER_LINES = 30;

export class Order extends BaseEntity<IOrderProps> {
  get tenantId() { return this.props.tenantId; }
  get establishmentId() { return this.props.establishmentId; }
  get tableId() { return this.props.tableId; }
  get tableLabel() { return this.props.tableLabel; }
  get businessDate() { return this.props.businessDate; }
  get dailyNumber() { return this.props.dailyNumber; }
  get status() { return this.props.status; }
  get customerName() { return this.props.customerName; }
  get notes() { return this.props.notes; }
  get items() { return [...this.props.items]; }
  get createdAt() { return this.props.createdAt; }
  get updatedAt() { return this.props.updatedAt; }
  get preparingAt() { return this.props.preparingAt; }
  get readyAt() { return this.props.readyAt; }
  get deliveredAt() { return this.props.deliveredAt; }
  get canceledAt() { return this.props.canceledAt; }

  get total(): Price {
    return Price.fromCents(this.props.items.reduce((sum, item) => sum + item.subtotal.cents, 0));
  }

  changeStatus(next: OrderStatus) {
    const previous = this.props.status;
    if (previous === next) return;

    if (!canTransition(previous, next)) {
      throw new BadRequestError(
        `Não é possível mudar o pedido de "${ORDER_STATUS_LABELS[previous]}" para "${ORDER_STATUS_LABELS[next]}".`,
      );
    }

    const now = new Date();
    this.props.status = next;
    this.props.updatedAt = now;

    if (next === OrderStatus.PREPARING) this.props.preparingAt ??= now;
    if (next === OrderStatus.READY) this.props.readyAt = now;
    if (next === OrderStatus.DELIVERED) this.props.deliveredAt = now;
    if (next === OrderStatus.CANCELED) this.props.canceledAt = now;
    // Voltou uma etapa: limpa o carimbo da etapa desfeita.
    if (previous === OrderStatus.READY && next === OrderStatus.PREPARING) this.props.readyAt = null;
    if (previous === OrderStatus.PREPARING && next === OrderStatus.PENDING) this.props.preparingAt = null;

    this.addDomainEvent(new OrderStatusChanged(this.id, this.tenantId, this.establishmentId, previous, next));
  }

  /** Cria um pedido novo vindo da mesa (status inicial PENDING). */
  static place(props: IPlaceOrderProps): Order {
    if (props.items.length === 0) {
      throw new BadRequestError("O pedido precisa ter pelo menos um item.");
    }
    if (props.items.length > MAX_ORDER_LINES) {
      throw new BadRequestError(`O pedido pode ter no máximo ${MAX_ORDER_LINES} itens diferentes.`);
    }

    const now = new Date();
    const order = new Order({
      ...props,
      status: OrderStatus.PENDING,
      customerName: props.customerName?.trim() || null,
      notes: props.notes?.trim() || null,
      createdAt: now,
      updatedAt: now,
      preparingAt: null,
      readyAt: null,
      deliveredAt: null,
      canceledAt: null,
    });

    order.addDomainEvent(
      new OrderPlaced(
        order.id,
        order.tenantId,
        order.establishmentId,
        order.dailyNumber,
        order.tableId,
        order.tableLabel,
        order.items.map((item) => ({
          menuItemId: item.menuItemId,
          name: item.name,
          unitPriceCents: item.unitPrice.cents,
          quantity: item.quantity,
          notes: item.notes,
        })),
      ),
    );
    return order;
  }

  /** Reidrata um pedido já persistido (sem disparar eventos). */
  static restore(props: IOrderProps, id: string): Order {
    return new Order(props, id);
  }
}
