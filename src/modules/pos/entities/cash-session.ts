import { BaseEntity } from "@/core/entities/base-entity";
import { BadRequestError } from "@/core/errors/bad-request.error";
import { Optional } from "@/core/types/optional";
import { CashMovementType, CashSessionStatus, PaymentMethod } from "@prisma/client";
import { randomUUID } from "crypto";

export { CashMovementType, CashSessionStatus };

export type AmountsByMethod = Partial<Record<PaymentMethod, number>>;

export interface ICashMovement {
  id: string;
  type: CashMovementType;
  amountCents: number;
  reason: string | null;
  createdById: string | null;
  authorizedById: string | null;
  createdAt: Date;
}

export interface ICashSessionProps {
  tenantId: string;
  establishmentId: string;
  /** Terminal do turno; null = caixa do painel. */
  workstationId: string | null;
  businessDate: string;
  status: CashSessionStatus;
  openingFloatCents: number;
  openedById: string | null;
  closedById: string | null;
  counted: AmountsByMethod | null;
  expected: AmountsByMethod | null;
  differenceCents: number | null;
  closingNotes: string | null;
  movements: ICashMovement[];
  openedAt: Date;
  closedAt: Date | null;
}

const MAX_CENTS = 100_000_000; // R$ 1 milhão por lançamento

function assertAmount(cents: number, label: string) {
  if (!Number.isInteger(cents) || cents < 0 || cents > MAX_CENTS) {
    throw new BadRequestError(`${label} deve ser em centavos, inteiro e não negativo.`);
  }
}

/**
 * Turno de caixa: abre com um fundo de troco, recebe pagamentos, suprimentos e
 * sangrias, e fecha com a conferência do que foi contado contra o esperado.
 */
export class CashSession extends BaseEntity<ICashSessionProps> {
  get tenantId() { return this.props.tenantId; }
  get establishmentId() { return this.props.establishmentId; }
  get workstationId() { return this.props.workstationId; }
  get businessDate() { return this.props.businessDate; }
  get status() { return this.props.status; }
  get isOpen() { return this.props.status === CashSessionStatus.OPEN; }
  get openingFloatCents() { return this.props.openingFloatCents; }
  get openedById() { return this.props.openedById; }
  get closedById() { return this.props.closedById; }
  get counted() { return this.props.counted; }
  get expected() { return this.props.expected; }
  get differenceCents() { return this.props.differenceCents; }
  get closingNotes() { return this.props.closingNotes; }
  get movements() { return [...this.props.movements]; }
  get openedAt() { return this.props.openedAt; }
  get closedAt() { return this.props.closedAt; }

  get suppliesCents() {
    return this.props.movements.filter((m) => m.type === CashMovementType.SUPPLY).reduce((s, m) => s + m.amountCents, 0);
  }

  get withdrawalsCents() {
    return this.props.movements.filter((m) => m.type === CashMovementType.WITHDRAWAL).reduce((s, m) => s + m.amountCents, 0);
  }

  /**
   * Esperado em cada forma de pagamento. Dinheiro na gaveta = fundo de troco +
   * vendas em dinheiro + suprimentos − sangrias (o troco já sai do valor da venda).
   */
  computeExpected(paymentsByMethod: AmountsByMethod): AmountsByMethod {
    const expected: AmountsByMethod = { ...paymentsByMethod };
    expected.CASH = this.props.openingFloatCents + (paymentsByMethod.CASH ?? 0) + this.suppliesCents - this.withdrawalsCents;
    return expected;
  }

  private assertOpen() {
    if (!this.isOpen) throw new BadRequestError("Este caixa já foi fechado.");
  }

  addMovement(data: { type: CashMovementType; amountCents: number; reason?: string | null; createdById: string | null; authorizedById?: string | null }, cashOnHandCents: number) {
    this.assertOpen();
    assertAmount(data.amountCents, "O valor");
    if (data.amountCents === 0) throw new BadRequestError("Informe um valor maior que zero.");
    if (data.type === CashMovementType.WITHDRAWAL && data.amountCents > cashOnHandCents) {
      throw new BadRequestError("A sangria é maior que o dinheiro esperado na gaveta.");
    }
    const movement: ICashMovement = {
      id: randomUUID(),
      type: data.type,
      amountCents: data.amountCents,
      reason: data.reason?.trim().slice(0, 200) || null,
      createdById: data.createdById,
      authorizedById: data.authorizedById ?? null,
      createdAt: new Date(),
    };
    this.props.movements.push(movement);
    return movement;
  }

  close(data: { counted: AmountsByMethod; expected: AmountsByMethod; closedById: string | null; notes?: string | null }) {
    this.assertOpen();
    for (const value of Object.values(data.counted)) assertAmount(value ?? 0, "O valor contado");
    const methods = new Set([...Object.keys(data.counted), ...Object.keys(data.expected)]) as Set<PaymentMethod>;
    let difference = 0;
    for (const method of methods) difference += (data.counted[method] ?? 0) - (data.expected[method] ?? 0);

    this.props.status = CashSessionStatus.CLOSED;
    this.props.counted = data.counted;
    this.props.expected = data.expected;
    this.props.differenceCents = difference;
    this.props.closingNotes = data.notes?.trim().slice(0, 300) || null;
    this.props.closedById = data.closedById;
    this.props.closedAt = new Date();
  }

  static open(props: {
    tenantId: string;
    establishmentId: string;
    workstationId: string | null;
    businessDate: string;
    openingFloatCents: number;
    openedById: string | null;
  }) {
    assertAmount(props.openingFloatCents, "O fundo de troco");
    return new CashSession({
      ...props,
      status: CashSessionStatus.OPEN,
      closedById: null,
      counted: null,
      expected: null,
      differenceCents: null,
      closingNotes: null,
      movements: [],
      openedAt: new Date(),
      closedAt: null,
    });
  }

  static restore(props: Optional<ICashSessionProps, never>, id: string) {
    return new CashSession(props, id);
  }
}
