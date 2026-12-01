import { IDomainEvent } from "@/core/events/domain-event";

export class OrderPlaced implements IDomainEvent {
  public readonly occurredAt = new Date();

  constructor(
    public readonly orderId: string,
    public readonly tenantId: string,
    public readonly establishmentId: string,
    public readonly dailyNumber: number,
  ) {}

  getAggregateId(): string {
    return this.orderId;
  }
}
