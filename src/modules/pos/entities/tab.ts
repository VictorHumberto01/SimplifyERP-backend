import { BaseEntity } from "@/core/entities/base-entity";
import { BadRequestError } from "@/core/errors/bad-request.error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { Optional } from "@/core/types/optional";
import { TabStatus } from "@prisma/client";
import { PaymentRegistered } from "../events/payment-registered.event";
import { TabClosed } from "../events/tab-closed.event";
import { TabItem, TabItemSource } from "./tab-item";
import { PaymentMethod, TabPayment } from "./tab-payment";
import { Discount } from "./value-objects/discount";
import { Money } from "./value-objects/money";

export { TabStatus };

export interface ITabProps {
  tenantId: string;
  establishmentId: string;
  businessDate: string;
  number: number;
  label: string;
  tableId: string | null;
  /** Terminal dono da venda; null = compartilhada (ex.: venda da mesa ainda não assumida). */
  workstationId: string | null;
  status: TabStatus;
  discount: Discount | null;
  items: TabItem[];
  payments: TabPayment[];
  openedById: string | null;
  closedById: string | null;
  cancelReason: string | null;
  openedAt: Date;
  closedAt: Date | null;
  canceledAt: Date | null;
  updatedAt: Date;
}

export interface INewTabItem {
  menuItemId?: string | null;
  productId?: string | null;
  name: string;
  unitPriceCents: number;
  quantity: number;
  notes?: string | null;
  source?: TabItemSource;
  orderId?: string | null;
  orderNumber?: number | null;
}

export interface INewPayment {
  method: PaymentMethod;
  amountCents: number;
  /** Dinheiro: valor entregue pelo cliente (>= amount). */
  receivedCents?: number | null;
  createdById?: string | null;
  cashSessionId?: string | null;
}

const MAX_ITEMS = 300;

function requireLabel(label: string) {
  const trimmed = label.trim();
  if (trimmed.length < 1 || trimmed.length > 40) throw new BadRequestError("O nome da venda deve ter entre 1 e 40 caracteres.");
  return trimmed;
}

/**
 * Venda do PDV (aggregate root; em restaurantes é a "comanda" da mesa). Concentra as regras de caixa: itens e
 * desconto só mudam com a comanda aberta, o pago nunca passa do total, e ela só
 * fecha quando o total estiver quitado.
 */
export class Tab extends BaseEntity<ITabProps> {
  get tenantId() { return this.props.tenantId; }
  get establishmentId() { return this.props.establishmentId; }
  get businessDate() { return this.props.businessDate; }
  get number() { return this.props.number; }
  get label() { return this.props.label; }
  get tableId() { return this.props.tableId; }
  get workstationId() { return this.props.workstationId; }
  get status() { return this.props.status; }
  get discount() { return this.props.discount; }
  get items() { return [...this.props.items]; }
  get payments() { return [...this.props.payments]; }
  get openedById() { return this.props.openedById; }
  get closedById() { return this.props.closedById; }
  get cancelReason() { return this.props.cancelReason; }
  get openedAt() { return this.props.openedAt; }
  get closedAt() { return this.props.closedAt; }
  get canceledAt() { return this.props.canceledAt; }
  get updatedAt() { return this.props.updatedAt; }
  get isOpen() { return this.props.status === TabStatus.OPEN; }

  get subtotalCents() {
    return this.props.items.reduce((sum, item) => sum + item.subtotalCents, 0);
  }

  get discountCents() {
    return this.props.discount?.amountFor(this.subtotalCents) ?? 0;
  }

  get totalCents() {
    return Math.max(0, this.subtotalCents - this.discountCents);
  }

  get paidCents() {
    return this.props.payments.reduce((sum, payment) => sum + payment.amount.cents, 0);
  }

  get remainingCents() {
    return Math.max(0, this.totalCents - this.paidCents);
  }

  private touch() {
    this.props.updatedAt = new Date();
  }

  /**
   * Um terminal vê as próprias vendas e as compartilhadas; o painel (sem
   * terminal) vê todas.
   */
  isVisibleTo(workstationId: string | null) {
    return workstationId === null || this.props.workstationId === null || this.props.workstationId === workstationId;
  }

  /** O caixa que recebe/finaliza uma venda compartilhada passa a ser o dono dela. */
  claimBy(workstationId: string | null) {
    if (workstationId && this.props.workstationId === null) {
      this.props.workstationId = workstationId;
      this.touch();
    }
  }

  private assertOpen() {
    if (!this.isOpen) throw new BadRequestError("Esta venda já foi encerrada e não pode ser alterada.");
  }

  /**
   * Itens/desconto não podem deixar o total abaixo do que já foi pago. Aplica a
   * mudança e, se violar a regra, desfaz antes de recusar — a comanda nunca fica
   * num estado inválido.
   */
  private applyKeepingPaidWithinTotal(change: () => void) {
    const snapshot = {
      items: [...this.props.items],
      quantities: this.props.items.map((item) => item.quantity),
      discount: this.props.discount,
    };
    change();
    if (this.paidCents > this.totalCents) {
      this.props.items = snapshot.items;
      snapshot.items.forEach((item, index) => item.changeQuantity(snapshot.quantities[index]));
      this.props.discount = snapshot.discount;
      throw new BadRequestError("O total ficaria menor que o valor já pago. Estorne um pagamento antes.");
    }
  }

  private getItem(itemId: string) {
    const item = this.props.items.find((i) => i.id === itemId);
    if (!item) throw new ResourceNotFoundError("Item não encontrado na venda.");
    return item;
  }

  rename(label: string) {
    this.assertOpen();
    this.props.label = requireLabel(label);
    this.touch();
  }

  addItem(data: INewTabItem): TabItem {
    this.assertOpen();

    // Mesmo produto lançado de novo no caixa (ex.: bipar duas vezes) soma na linha
    // existente. Itens com observação ou vindos de pedido da mesa ficam separados.
    const catalogId = data.productId ?? data.menuItemId;
    const sameLine =
      catalogId && !data.notes?.trim() && (data.source ?? "MANUAL") === "MANUAL"
        ? this.props.items.find(
            (item) =>
              (item.productId ?? item.menuItemId) === catalogId &&
              item.source === "MANUAL" &&
              !item.notes &&
              item.unitPrice.cents === data.unitPriceCents,
          )
        : undefined;
    if (sameLine) {
      sameLine.changeQuantity(sameLine.quantity + data.quantity);
      this.touch();
      return sameLine;
    }

    if (this.props.items.length >= MAX_ITEMS) throw new BadRequestError(`A venda pode ter no máximo ${MAX_ITEMS} itens.`);

    const item = TabItem.create({
      menuItemId: data.menuItemId ?? null,
      productId: data.productId ?? null,
      name: data.name,
      unitPrice: Money.fromCents(data.unitPriceCents, "O preço"),
      quantity: data.quantity,
      notes: data.notes ?? null,
      source: data.source ?? "MANUAL",
      orderId: data.orderId ?? null,
      orderNumber: data.orderNumber ?? null,
    });
    this.props.items.push(item);
    this.touch();
    return item;
  }

  changeItemQuantity(itemId: string, quantity: number) {
    this.assertOpen();
    const item = this.getItem(itemId);
    this.applyKeepingPaidWithinTotal(() => item.changeQuantity(quantity));
    this.touch();
  }

  removeItem(itemId: string) {
    this.assertOpen();
    this.getItem(itemId);
    this.applyKeepingPaidWithinTotal(() => {
      this.props.items = this.props.items.filter((i) => i.id !== itemId);
    });
    this.touch();
  }

  setDiscount(discount: Discount | null) {
    this.assertOpen();
    this.applyKeepingPaidWithinTotal(() => {
      this.props.discount = discount;
    });
    this.touch();
  }

  registerPayment(data: INewPayment): TabPayment {
    this.assertOpen();
    if (this.props.items.length === 0) throw new BadRequestError("Lance itens antes de receber pagamentos.");

    const amount = Money.fromCents(data.amountCents, "O valor do pagamento");
    if (amount.cents === 0) throw new BadRequestError("O valor do pagamento deve ser maior que zero.");
    if (amount.cents > this.remainingCents) {
      throw new BadRequestError("O pagamento é maior que o valor restante da venda.");
    }

    let received: Money | null = null;
    let change = Money.fromCents(0);
    if (data.method === PaymentMethod.CASH && data.receivedCents != null) {
      received = Money.fromCents(data.receivedCents, "O valor recebido");
      if (received.cents < amount.cents) throw new BadRequestError("O valor recebido é menor que o valor do pagamento.");
      change = Money.fromCents(received.cents - amount.cents);
    }

    const payment = TabPayment.create({
      method: data.method,
      amount,
      received,
      change,
      createdById: data.createdById ?? null,
      cashSessionId: data.cashSessionId ?? null,
    });
    this.props.payments.push(payment);
    this.touch();
    this.addDomainEvent(new PaymentRegistered(this.id, this.tenantId, this.establishmentId, payment.method, amount.cents));
    return payment;
  }

  /** Estorno de um pagamento lançado errado (só com a comanda aberta). */
  removePayment(paymentId: string) {
    this.assertOpen();
    if (!this.props.payments.some((p) => p.id === paymentId)) throw new ResourceNotFoundError("Pagamento não encontrado.");
    this.props.payments = this.props.payments.filter((p) => p.id !== paymentId);
    this.touch();
  }

  close(closedById: string | null) {
    this.assertOpen();
    if (this.props.items.length === 0) throw new BadRequestError("Venda vazia: cancele em vez de finalizar.");
    if (this.remainingCents > 0) throw new BadRequestError("Ainda falta receber parte do total da venda.");

    this.props.status = TabStatus.CLOSED;
    this.props.closedAt = new Date();
    this.props.closedById = closedById;
    this.touch();
    this.addDomainEvent(
      new TabClosed(
        this.id,
        this.tenantId,
        this.establishmentId,
        this.totalCents,
        this.props.items.map((item) => ({
          productId: item.productId,
          menuItemId: item.menuItemId,
          quantity: item.quantity,
          unitPriceCents: item.unitPrice.cents,
        })),
      ),
    );
  }

  cancel(reason: string, closedById: string | null) {
    this.assertOpen();
    if (this.props.payments.length > 0) throw new BadRequestError("Estorne os pagamentos antes de cancelar a venda.");
    const trimmed = reason.trim();
    if (trimmed.length < 3) throw new BadRequestError("Informe o motivo do cancelamento.");

    this.props.status = TabStatus.CANCELED;
    this.props.canceledAt = new Date();
    this.props.cancelReason = trimmed;
    this.props.closedById = closedById;
    this.touch();
  }

  static open(props: {
    tenantId: string;
    establishmentId: string;
    businessDate: string;
    number: number;
    label?: string | null;
    tableId?: string | null;
    workstationId?: string | null;
    openedById?: string | null;
  }): Tab {
    return new Tab({
      tenantId: props.tenantId,
      establishmentId: props.establishmentId,
      businessDate: props.businessDate,
      number: props.number,
      label: requireLabel(props.label?.trim() || `Venda ${props.number}`),
      tableId: props.tableId ?? null,
      workstationId: props.workstationId ?? null,
      status: TabStatus.OPEN,
      discount: null,
      items: [],
      payments: [],
      openedById: props.openedById ?? null,
      closedById: null,
      cancelReason: null,
      openedAt: new Date(),
      closedAt: null,
      canceledAt: null,
      updatedAt: new Date(),
    });
  }

  static restore(props: Optional<ITabProps, never>, id: string): Tab {
    return new Tab(props, id);
  }
}
