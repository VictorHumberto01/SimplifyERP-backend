import { BaseEntity } from "@/core/entities/base-entity";
import { Optional } from "@/core/types/optional";
import { PaymentMethod } from "@prisma/client";
import { Money } from "./value-objects/money";

export { PaymentMethod };

export interface ITabPaymentProps {
  method: PaymentMethod;
  amount: Money;
  /** Só dinheiro: quanto o cliente entregou (o troco é a diferença). */
  received: Money | null;
  change: Money;
  createdById: string | null;
  /** Turno de caixa em que o pagamento entrou. */
  cashSessionId: string | null;
  createdAt: Date;
}

export class TabPayment extends BaseEntity<ITabPaymentProps> {
  get method() { return this.props.method; }
  get amount() { return this.props.amount; }
  get received() { return this.props.received; }
  get change() { return this.props.change; }
  get createdById() { return this.props.createdById; }
  get cashSessionId() { return this.props.cashSessionId; }
  get createdAt() { return this.props.createdAt; }

  static create(props: Optional<ITabPaymentProps, "received" | "change" | "createdById" | "cashSessionId" | "createdAt">, id?: string) {
    return new TabPayment(
      {
        ...props,
        received: props.received ?? null,
        change: props.change ?? Money.fromCents(0),
        createdById: props.createdById ?? null,
        cashSessionId: props.cashSessionId ?? null,
        createdAt: props.createdAt ?? new Date(),
      },
      id,
    );
  }
}
