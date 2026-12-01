import { OrderStatus } from "../entities/value-objects/order-status";

/** Estabelecimento sobre o qual a operação acontece (resolvido via CoreGateway). */
export interface IEstablishmentContext {
  tenantId: string;
  establishmentId: string;
}

export interface ICreateMenuItemDto {
  name: string;
  description?: string | null;
  category?: string | null;
  priceCents: number;
  available?: boolean;
}

export interface IUpdateMenuItemDto {
  name?: string;
  description?: string | null;
  category?: string | null;
  priceCents?: number;
  available?: boolean;
  position?: number;
}

export interface ITableDto {
  label: string;
}

export interface IPlaceOrderItemDto {
  menuItemId: string;
  quantity: number;
  notes?: string | null;
}

export interface IPlaceOrderDto {
  customerName?: string | null;
  notes?: string | null;
  items: IPlaceOrderItemDto[];
}

export interface IChangeOrderStatusDto {
  status: OrderStatus;
}

export interface IKitchenSettingsDto {
  warningAfterMinutes: number;
  lateAfterMinutes: number;
}
