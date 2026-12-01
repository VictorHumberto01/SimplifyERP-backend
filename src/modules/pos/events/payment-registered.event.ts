import { IDomainEvent } from "@/core/events/domain-event";
import { PaymentMethod } from "@prisma/client";

export class PaymentRegistered implements IDomainEvent {
  public readonly occurredAt = new Date();

  constructor(
    public readonly tabId: string,
    public readonly tenantId: string,
    public readonly establishmentId: string,
    public readonly method: PaymentMethod,
    public readonly amountCents: number,
  ) {}

  getAggregateId(): string {
    return this.tabId;
  }
}
