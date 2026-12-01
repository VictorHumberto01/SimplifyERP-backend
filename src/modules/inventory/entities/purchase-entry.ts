import { BaseEntity } from "@/core/entities/base-entity";
import { BadRequestError } from "@/core/errors/bad-request.error";
import { Optional } from "@/core/types/optional";
import { PurchaseEntryStatus } from "@prisma/client";
import { randomUUID } from "crypto";

export { PurchaseEntryStatus };

export interface IPurchaseItem {
  id: string;
  productId: string;
  quantity: number;
  unitCostCents: number;
}

export interface IPurchaseEntryProps {
  tenantId: string;
  establishmentId: string;
  supplierId: string | null;
  documentNumber: string | null;
  issuedAt: Date | null;
  status: PurchaseEntryStatus;
  notes: string | null;
  items: IPurchaseItem[];
  createdById: string | null;
  postedById: string | null;
  createdAt: Date;
  updatedAt: Date;
  postedAt: Date | null;
}

const MAX_ITEMS = 500;

/**
 * Entrada de mercadoria (compra). Nasce como rascunho editável; ao ser lançada,
 * dá entrada no estoque e recalcula o custo médio de cada produto. Lançada, não
 * muda mais (correções viram acerto de estoque).
 */
export class PurchaseEntry extends BaseEntity<IPurchaseEntryProps> {
  get tenantId() { return this.props.tenantId; }
  get establishmentId() { return this.props.establishmentId; }
  get supplierId() { return this.props.supplierId; }
  get documentNumber() { return this.props.documentNumber; }
  get issuedAt() { return this.props.issuedAt; }
  get status() { return this.props.status; }
  get notes() { return this.props.notes; }
  get items() { return [...this.props.items]; }
  get createdById() { return this.props.createdById; }
  get postedById() { return this.props.postedById; }
  get createdAt() { return this.props.createdAt; }
  get updatedAt() { return this.props.updatedAt; }
  get postedAt() { return this.props.postedAt; }

  get totalCents() {
    return this.props.items.reduce((sum, item) => sum + item.quantity * item.unitCostCents, 0);
  }

  private assertDraft() {
    if (this.props.status !== PurchaseEntryStatus.DRAFT) {
      throw new BadRequestError("Esta entrada já foi lançada ou cancelada e não pode ser alterada.");
    }
  }

  update(data: {
    supplierId?: string | null;
    documentNumber?: string | null;
    issuedAt?: Date | null;
    notes?: string | null;
    items?: { productId: string; quantity: number; unitCostCents: number }[];
  }) {
    this.assertDraft();
    if (data.supplierId !== undefined) this.props.supplierId = data.supplierId;
    if (data.documentNumber !== undefined) this.props.documentNumber = data.documentNumber?.trim().slice(0, 60) || null;
    if (data.issuedAt !== undefined) this.props.issuedAt = data.issuedAt;
    if (data.notes !== undefined) this.props.notes = data.notes?.trim().slice(0, 300) || null;
    if (data.items !== undefined) this.props.items = PurchaseEntry.normalizeItems(data.items);
    this.props.updatedAt = new Date();
  }

  post(postedById: string | null) {
    this.assertDraft();
    if (this.props.items.length === 0) throw new BadRequestError("Adicione itens antes de lançar a entrada.");
    this.props.status = PurchaseEntryStatus.POSTED;
    this.props.postedAt = new Date();
    this.props.postedById = postedById;
    this.props.updatedAt = new Date();
  }

  cancel() {
    this.assertDraft();
    this.props.status = PurchaseEntryStatus.CANCELED;
    this.props.updatedAt = new Date();
  }

  private static normalizeItems(items: { productId: string; quantity: number; unitCostCents: number; id?: string }[]) {
    if (items.length > MAX_ITEMS) throw new BadRequestError(`Uma entrada pode ter no máximo ${MAX_ITEMS} itens.`);
    return items.map((item) => {
      if (!Number.isInteger(item.quantity) || item.quantity <= 0 || item.quantity > 1_000_000) {
        throw new BadRequestError("A quantidade de cada item deve ser um inteiro positivo.");
      }
      if (!Number.isInteger(item.unitCostCents) || item.unitCostCents < 0 || item.unitCostCents > 10_000_000_00) {
        throw new BadRequestError("O custo unitário deve ser em centavos, inteiro e não negativo.");
      }
      return { id: item.id ?? randomUUID(), productId: item.productId, quantity: item.quantity, unitCostCents: item.unitCostCents };
    });
  }

  static create(
    props: Optional<
      IPurchaseEntryProps,
      "supplierId" | "documentNumber" | "issuedAt" | "status" | "notes" | "items" | "createdById" | "postedById" | "createdAt" | "updatedAt" | "postedAt"
    >,
    id?: string,
  ) {
    return new PurchaseEntry(
      {
        ...props,
        supplierId: props.supplierId ?? null,
        documentNumber: props.documentNumber?.trim() || null,
        issuedAt: props.issuedAt ?? null,
        status: props.status ?? PurchaseEntryStatus.DRAFT,
        notes: props.notes?.trim() || null,
        items: id ? (props.items ?? []) : PurchaseEntry.normalizeItems(props.items ?? []),
        createdById: props.createdById ?? null,
        postedById: props.postedById ?? null,
        createdAt: props.createdAt ?? new Date(),
        updatedAt: props.updatedAt ?? new Date(),
        postedAt: props.postedAt ?? null,
      },
      id,
    );
  }
}
