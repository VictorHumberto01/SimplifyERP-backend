import { BaseEntity } from "@/core/entities/base-entity";
import { BadRequestError } from "@/core/errors/bad-request.error";
import { Price } from "./value-objects/price";

export interface IOrderItemProps {
  menuItemId: string;
  /** Snapshot do nome/preço no momento do pedido — editar o cardápio depois não altera pedidos antigos. */
  name: string;
  unitPrice: Price;
  quantity: number;
  notes: string | null;
}

export const MAX_ITEM_QUANTITY = 50;

export class OrderItem extends BaseEntity<IOrderItemProps> {
  get menuItemId() { return this.props.menuItemId; }
  get name() { return this.props.name; }
  get unitPrice() { return this.props.unitPrice; }
  get quantity() { return this.props.quantity; }
  get notes() { return this.props.notes; }

  get subtotal(): Price {
    return this.props.unitPrice.multiply(this.props.quantity);
  }

  static create(props: IOrderItemProps, id?: string) {
    if (!Number.isInteger(props.quantity) || props.quantity < 1 || props.quantity > MAX_ITEM_QUANTITY) {
      throw new BadRequestError(`A quantidade de cada item deve ser entre 1 e ${MAX_ITEM_QUANTITY}.`);
    }
    return new OrderItem({ ...props, notes: props.notes?.trim() || null }, id);
  }
}
