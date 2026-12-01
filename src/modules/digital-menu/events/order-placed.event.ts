import { IDomainEvent } from "@/core/events/domain-event";

export interface IOrderPlacedItem {
  menuItemId: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
  notes: string | null;
}

/**
 * Pedido enviado pela mesa. Além de avisar a cozinha, é o contrato de integração
 * com outros módulos (ex. o PDV lança os itens na comanda da mesa) — por isso
 * carrega um retrato completo do pedido, e quem escuta não precisa consultar o
 * domínio do Cardápio Digital.
 */
export class OrderPlaced implements IDomainEvent {
  public readonly occurredAt = new Date();

  constructor(
    public readonly orderId: string,
    public readonly tenantId: string,
    public readonly establishmentId: string,
    public readonly dailyNumber: number,
    public readonly tableId: string,
    public readonly tableLabel: string,
    public readonly items: IOrderPlacedItem[],
  ) {}

  getAggregateId(): string {
    return this.orderId;
  }
}
