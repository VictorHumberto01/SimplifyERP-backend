import { DiscountType } from "../entities/value-objects/discount";
import { PaymentMethod } from "../entities/tab-payment";

export interface IPosContext {
  tenantId: string;
  establishmentId: string;
}

export interface IOpenTabDto {
  label?: string | null;
}

/** Produto do Estoque (productId), item do cardápio (menuItemId) ou avulso (name + unitPriceCents). */
export interface IAddTabItemDto {
  productId?: string | null;
  menuItemId?: string | null;
  name?: string | null;
  unitPriceCents?: number | null;
  quantity: number;
  notes?: string | null;
}

export interface IUpdateTabItemDto {
  quantity: number;
}

export interface ISetDiscountDto {
  type: DiscountType | null;
  value?: number | null;
}

export interface IRegisterPaymentDto {
  method: PaymentMethod;
  amountCents: number;
  receivedCents?: number | null;
}

export interface ICancelTabDto {
  reason: string;
}
