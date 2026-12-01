import { IDomainEvent } from "@/core/events/domain-event";

export class MenuPublished implements IDomainEvent {
  public readonly occurredAt = new Date();

  constructor(
    public readonly menuId: string,
    public readonly tenantId: string,
    public readonly establishmentId: string,
  ) {}

  getAggregateId(): string {
    return this.menuId;
  }
}
