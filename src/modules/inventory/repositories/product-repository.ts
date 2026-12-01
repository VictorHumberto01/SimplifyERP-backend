import { Product } from "../entities/product";
import { IStockMovement, StockMovementType } from "../entities/stock-movement";

export interface IListProductsFilters {
  search?: string;
  lowStock?: boolean;
  activeOnly?: boolean;
}

export interface INewStockMovement {
  type: StockMovementType;
  quantity: number;
  reason?: string | null;
  referenceId?: string | null;
  createdById?: string | null;
}

export interface IProductRepository {
  list(establishmentId: string, filters?: IListProductsFilters): Promise<Product[]>;
  getById(id: string): Promise<Product | null>;
  getByCode(establishmentId: string, field: "sku" | "barcode", value: string): Promise<Product | null>;
  save(product: Product): Promise<Product>;
  /** Aplica a movimentação com incremento atômico do saldo e devolve o registro. */
  applyMovement(productId: string, movement: INewStockMovement): Promise<IStockMovement>;
  hasMovement(productId: string, type: StockMovementType, referenceId: string): Promise<boolean>;
  listMovements(productId: string, limit?: number): Promise<IStockMovement[]>;
}
