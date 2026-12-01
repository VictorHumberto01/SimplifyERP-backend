import { ProductUnit } from "../entities/product";

export interface IInventoryContext {
  tenantId: string;
  establishmentId: string;
}

export interface IProductDto {
  name: string;
  sku?: string | null;
  barcode?: string | null;
  category?: string | null;
  unit?: ProductUnit;
  priceCents: number;
  costCents?: number | null;
  trackStock?: boolean;
  minStock?: number;
  active?: boolean;
  /** Só na criação: saldo inicial (vira uma movimentação de entrada). */
  initialStock?: number;
}

export interface IStockEntryDto {
  /** IN = entrada (compra/recebimento); ADJUSTMENT = acerto de inventário (+/-). */
  type: "IN" | "ADJUSTMENT";
  quantity: number;
  reason?: string | null;
}
