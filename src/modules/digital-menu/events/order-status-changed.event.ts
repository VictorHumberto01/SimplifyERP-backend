import { IDomainEvent } from "@/core/events/domain-event";
import { OrderStatus } from "@prisma/client";

export class OrderStatusChanged implements IDomainEvent {
  public readonly occurredAt = new Date();

  constructor(
    public readonly orderId: string,
    public readonly tenantId: string,
    public readonly establishmentId: string,
    public readonly previousStatus: OrderStatus,
    public readonly status: OrderStatus,
  ) {}

  getAggregateId(): string {
    return this.orderId;
  }
}
