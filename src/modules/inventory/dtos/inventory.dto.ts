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
  brand?: string | null;
  supplierId?: string | null;
  maxStock?: number | null;
  unit?: ProductUnit;
  priceCents: number;
  costCents?: number | null;
  trackStock?: boolean;
  minStock?: number;
  active?: boolean;
  /** Só na criação: saldo inicial (vira uma movimentação de entrada). */
  initialStock?: number;
}

/**
 * Movimentação manual: IN = entrada avulsa (+); ADJUSTMENT = acerto (+/-);
 * LOSS = perda/avaria (−); INTERNAL_USE = consumo interno (−). Em LOSS e
 * INTERNAL_USE a quantidade é informada positiva e sai do estoque.
 */
export type ManualMovementType = "IN" | "ADJUSTMENT" | "LOSS" | "INTERNAL_USE";

export interface IStockEntryDto {
  type: ManualMovementType;
  quantity: number;
  reason?: string | null;
}
