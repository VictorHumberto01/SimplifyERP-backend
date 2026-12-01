import { IDomainEvent } from "@/core/events/domain-event";

export interface ITabClosedItem {
  productId: string | null;
  menuItemId: string | null;
  quantity: number;
  /** Preço unitário de tabela da linha (sem o desconto da venda). */
  unitPriceCents: number;
}

/**
 * Venda finalizada (paga). Contrato de integração: o Estoque baixa os produtos
 * vendidos; no futuro o Financeiro lança no fluxo de caixa.
 */
export class TabClosed implements IDomainEvent {
  public readonly occurredAt = new Date();

  constructor(
    public readonly tabId: string,
    public readonly tenantId: string,
    public readonly establishmentId: string,
    public readonly totalCents: number,
    public readonly items: ITabClosedItem[],
  ) {}

  getAggregateId(): string {
    return this.tabId;
  }
}
