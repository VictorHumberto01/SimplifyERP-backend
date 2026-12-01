import { BaseEntity } from "@/core/entities/base-entity";
import { BadRequestError } from "@/core/errors/bad-request.error";
import { Optional } from "@/core/types/optional";
import { Money } from "./value-objects/money";

export type TabItemSource = "MANUAL" | "DIGITAL_MENU";

export interface ITabItemProps {
  menuItemId: string | null;
  /** Produto do Estoque (quando vendido pelo catálogo do Estoque). */
  productId: string | null;
  name: string;
  unitPrice: Money;
  quantity: number;
  notes: string | null;
  source: TabItemSource;
  orderId: string | null;
  orderNumber: number | null;
  createdAt: Date;
}

export const MAX_TAB_ITEM_QUANTITY = 99;

function assertQuantity(quantity: number) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_TAB_ITEM_QUANTITY) {
    throw new BadRequestError(`A quantidade deve ser entre 1 e ${MAX_TAB_ITEM_QUANTITY}.`);
  }
}

export class TabItem extends BaseEntity<ITabItemProps> {
  get menuItemId() { return this.props.menuItemId; }
  get productId() { return this.props.productId; }
  get name() { return this.props.name; }
  get unitPrice() { return this.props.unitPrice; }
  get quantity() { return this.props.quantity; }
  get notes() { return this.props.notes; }
  get source() { return this.props.source; }
  get orderId() { return this.props.orderId; }
  get orderNumber() { return this.props.orderNumber; }
  get createdAt() { return this.props.createdAt; }

  get subtotalCents() {
    return this.props.unitPrice.cents * this.props.quantity;
  }

  changeQuantity(quantity: number) {
    assertQuantity(quantity);
    this.props.quantity = quantity;
  }

  static create(
    props: Optional<ITabItemProps, "menuItemId" | "productId" | "notes" | "source" | "orderId" | "orderNumber" | "createdAt">,
    id?: string,
  ) {
    const name = props.name.trim();
    if (name.length < 1 || name.length > 80) throw new BadRequestError("O nome do item deve ter entre 1 e 80 caracteres.");
    assertQuantity(props.quantity);
    return new TabItem(
      {
        ...props,
        name,
        menuItemId: props.menuItemId ?? null,
        productId: props.productId ?? null,
        notes: props.notes?.trim() || null,
        source: props.source ?? "MANUAL",
        orderId: props.orderId ?? null,
        orderNumber: props.orderNumber ?? null,
        createdAt: props.createdAt ?? new Date(),
      },
      id,
    );
  }
}
