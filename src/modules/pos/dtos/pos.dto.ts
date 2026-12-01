import { DiscountType } from "../entities/value-objects/discount";
import { PaymentMethod } from "../entities/tab-payment";

export interface IPosContext {
  tenantId: string;
  establishmentId: string;
  /**
   * Terminal de PDV de onde vem a operação. Cada terminal só enxerga as próprias
   * vendas (e as compartilhadas). Null = painel do dono, que enxerga todas.
   */
  workstationId: string | null;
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

export interface IRefundPaymentDto {
  /** PIN do administrador — exigido quando quem estorna não é o admin (ex.: operador no terminal). */
  adminPin?: string | null;
}

export type ICountedDto = Partial<Record<PaymentMethod, number>>;

export interface IOpenCashDto {
  openingFloatCents: number;
}

export interface ICashMovementDto {
  amountCents: number;
  reason?: string | null;
  /** Sangria no terminal: PIN do administrador. */
  adminPin?: string | null;
}

export interface ICloseCashDto {
  /** Contado por forma de pagamento (dinheiro obrigatório). */
  counted: ICountedDto;
  notes?: string | null;
}

export interface ICancelTabDto {
  reason: string;
  /** PIN do administrador — exigido quando quem cancela não é o admin (ex.: operador no terminal). */
  adminPin?: string | null;
}
