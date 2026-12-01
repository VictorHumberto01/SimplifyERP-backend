import { StockMovementType } from "@prisma/client";

export { StockMovementType };

export interface IStockMovement {
  id: string;
  productId: string;
  type: StockMovementType;
  /** Positivo entra, negativo sai. */
  quantity: number;
  balanceAfter: number;
  /** Custo unitário no momento (custo médio em vendas/saídas; custo da nota em compras). */
  unitCostCents: number | null;
  /** Preço de venda unitário (só SALE). */
  unitPriceCents: number | null;
  reason: string | null;
  referenceId: string | null;
  createdById: string | null;
  createdAt: Date;
}

export const MOVEMENT_LABELS: Record<StockMovementType, string> = {
  IN: "Entrada manual",
  PURCHASE: "Entrada por compra",
  ADJUSTMENT: "Acerto",
  INVENTORY_COUNT: "Inventário",
  LOSS: "Perda / avaria",
  INTERNAL_USE: "Consumo interno",
  SALE: "Venda",
  SALE_REVERSAL: "Estorno de venda",
};
