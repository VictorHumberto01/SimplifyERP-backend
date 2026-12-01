import { StockMovementType } from "@prisma/client";

export { StockMovementType };

export interface IStockMovement {
  id: string;
  productId: string;
  type: StockMovementType;
  /** Positivo entra, negativo sai. */
  quantity: number;
  balanceAfter: number;
  reason: string | null;
  referenceId: string | null;
  createdById: string | null;
  createdAt: Date;
}
