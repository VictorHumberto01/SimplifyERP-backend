import { BaseEntity } from "@/core/entities/base-entity";
import { BadRequestError } from "@/core/errors/bad-request.error";
import { Optional } from "@/core/types/optional";

export const PRODUCT_UNITS = ["UN", "KG", "G", "L", "ML", "CX", "PCT", "DZ", "M"] as const;
export type ProductUnit = (typeof PRODUCT_UNITS)[number];

export interface IProductProps {
  tenantId: string;
  establishmentId: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  category: string | null;
  brand: string | null;
  /** Fornecedor padrão (sugestão de compra). */
  supplierId: string | null;
  unit: ProductUnit;
  priceCents: number;
  /** Custo médio ponderado (recalculado a cada entrada de compra). */
  costCents: number | null;
  lastPurchaseCostCents: number | null;
  trackStock: boolean;
  stockQuantity: number;
  minStock: number;
  /** Estoque ideal: a sugestão de compra completa até aqui. */
  maxStock: number | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface IProductChanges {
  name?: string;
  sku?: string | null;
  barcode?: string | null;
  category?: string | null;
  brand?: string | null;
  supplierId?: string | null;
  unit?: ProductUnit;
  priceCents?: number;
  costCents?: number | null;
  trackStock?: boolean;
  minStock?: number;
  maxStock?: number | null;
  active?: boolean;
}

const MAX_CENTS = 10_000_000_00;

const text = (value: string | null | undefined, max: number, label: string) => {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  if (trimmed.length > max) throw new BadRequestError(`${label} deve ter no máximo ${max} caracteres.`);
  return trimmed;
};

function cents(value: number, label: string) {
  if (!Number.isInteger(value) || value < 0 || value > MAX_CENTS) {
    throw new BadRequestError(`${label} deve ser em centavos, inteiro e não negativo.`);
  }
  return value;
}

/**
 * Produto do estoque: o que um negócio vende ou controla (mercado, loja,
 * restaurante...). É o catálogo do PDV quando o módulo Estoque está ativo.
 * O saldo (`stockQuantity`) só muda por movimentação — ver StockMovement.
 */
export class Product extends BaseEntity<IProductProps> {
  get tenantId() { return this.props.tenantId; }
  get establishmentId() { return this.props.establishmentId; }
  get name() { return this.props.name; }
  get sku() { return this.props.sku; }
  get barcode() { return this.props.barcode; }
  get category() { return this.props.category; }
  get brand() { return this.props.brand; }
  get supplierId() { return this.props.supplierId; }
  get lastPurchaseCostCents() { return this.props.lastPurchaseCostCents; }
  get maxStock() { return this.props.maxStock; }
  get unit() { return this.props.unit; }
  get priceCents() { return this.props.priceCents; }
  get costCents() { return this.props.costCents; }
  get trackStock() { return this.props.trackStock; }
  get stockQuantity() { return this.props.stockQuantity; }
  get minStock() { return this.props.minStock; }
  get active() { return this.props.active; }
  get createdAt() { return this.props.createdAt; }
  get updatedAt() { return this.props.updatedAt; }
  get deletedAt() { return this.props.deletedAt; }

  /** Margem bruta sobre o preço (%), quando há custo. */
  get marginPercent(): number | null {
    if (this.props.costCents == null || this.props.priceCents === 0) return null;
    return Math.round(((this.props.priceCents - this.props.costCents) / this.props.priceCents) * 1000) / 10;
  }

  /** Quanto comprar para voltar ao estoque ideal (ou ao dobro do mínimo, se não houver ideal). */
  get suggestedPurchaseQuantity(): number {
    if (!this.props.trackStock || !this.isLowStock) return 0;
    const target = this.props.maxStock ?? Math.max(this.props.minStock * 2, this.props.minStock + 1);
    return Math.max(target - this.props.stockQuantity, 0);
  }

  /**
   * Custo médio ponderado após uma entrada: (saldo × custo atual + qtd × custo da
   * nota) ÷ (saldo + qtd). Saldo zerado ou negativo não pesa — vale o custo novo.
   */
  static weightedAverageCost(currentQty: number, currentCost: number | null, inQty: number, inUnitCost: number): number {
    if (currentQty <= 0 || currentCost == null) return inUnitCost;
    return Math.round((currentQty * currentCost + inQty * inUnitCost) / (currentQty + inQty));
  }

  /** Abaixo do mínimo (só para produtos com controle de estoque). */
  get isLowStock() {
    return this.props.trackStock && this.props.stockQuantity <= this.props.minStock;
  }

  update(changes: IProductChanges) {
    const next = Product.normalize({ ...this.props, ...changes });
    Object.assign(this.props, next, { updatedAt: new Date() });
  }

  softDelete() {
    this.props.deletedAt = new Date();
    this.props.active = false;
    this.props.updatedAt = new Date();
  }

  private static normalize<T extends Partial<IProductProps>>(props: T): T {
    const name = props.name?.trim() ?? "";
    if (name.length < 2 || name.length > 80) throw new BadRequestError("O nome do produto deve ter entre 2 e 80 caracteres.");
    if (props.unit && !PRODUCT_UNITS.includes(props.unit)) throw new BadRequestError("Unidade inválida.");
    if (props.minStock !== undefined && (!Number.isInteger(props.minStock) || props.minStock < 0)) {
      throw new BadRequestError("O estoque mínimo deve ser um número inteiro não negativo.");
    }
    if (props.maxStock != null && (!Number.isInteger(props.maxStock) || props.maxStock < (props.minStock ?? 0))) {
      throw new BadRequestError("O estoque ideal deve ser um inteiro maior ou igual ao mínimo.");
    }
    const barcode = text(props.barcode, 32, "O código de barras");
    if (barcode && !/^[A-Za-z0-9-]+$/.test(barcode)) throw new BadRequestError("Código de barras inválido.");

    return {
      ...props,
      name,
      sku: text(props.sku, 40, "O código (SKU)"),
      barcode,
      category: text(props.category, 40, "A categoria"),
      brand: text(props.brand, 40, "A marca"),
      priceCents: cents(props.priceCents ?? 0, "O preço"),
      costCents: props.costCents == null ? null : cents(props.costCents, "O custo"),
    };
  }

  static create(
    props: Optional<
      IProductProps,
      | "sku"
      | "barcode"
      | "category"
      | "brand"
      | "supplierId"
      | "unit"
      | "costCents"
      | "lastPurchaseCostCents"
      | "trackStock"
      | "stockQuantity"
      | "minStock"
      | "maxStock"
      | "active"
      | "createdAt"
      | "updatedAt"
      | "deletedAt"
    >,
    id?: string,
  ) {
    const base: IProductProps = {
      ...props,
      sku: props.sku ?? null,
      barcode: props.barcode ?? null,
      category: props.category ?? null,
      brand: props.brand ?? null,
      supplierId: props.supplierId ?? null,
      unit: props.unit ?? "UN",
      costCents: props.costCents ?? null,
      lastPurchaseCostCents: props.lastPurchaseCostCents ?? null,
      maxStock: props.maxStock ?? null,
      trackStock: props.trackStock ?? true,
      stockQuantity: props.stockQuantity ?? 0,
      minStock: props.minStock ?? 0,
      active: props.active ?? true,
      createdAt: props.createdAt ?? new Date(),
      updatedAt: props.updatedAt ?? new Date(),
      deletedAt: props.deletedAt ?? null,
    };
    return new Product(id ? base : Product.normalize(base), id);
  }
}
