import { BaseEntity } from "@/core/entities/base-entity";
import { BadRequestError } from "@/core/errors/bad-request.error";
import { Optional } from "@/core/types/optional";
import { InventoryCountStatus } from "@prisma/client";
import { randomUUID } from "crypto";

export { InventoryCountStatus };

export interface ICountItem {
  id: string;
  productId: string;
  /** Saldo do sistema no momento em que a contagem foi finalizada. */
  expectedQuantity: number | null;
  /** Quantidade contada; null = não contado (não gera acerto). */
  countedQuantity: number | null;
}

export interface IInventoryCountProps {
  tenantId: string;
  establishmentId: string;
  status: InventoryCountStatus;
  notes: string | null;
  items: ICountItem[];
  createdById: string | null;
  finishedById: string | null;
  createdAt: Date;
  updatedAt: Date;
  finishedAt: Date | null;
}

/**
 * Inventário (contagem física). Lista os produtos a contar; a equipe lança o
 * que encontrou; ao finalizar, a diferença para o saldo do sistema vira acerto
 * de estoque. Itens não contados ficam como estão.
 */
export class InventoryCount extends BaseEntity<IInventoryCountProps> {
  get tenantId() { return this.props.tenantId; }
  get establishmentId() { return this.props.establishmentId; }
  get status() { return this.props.status; }
  get notes() { return this.props.notes; }
  get items() { return [...this.props.items]; }
  get createdById() { return this.props.createdById; }
  get finishedById() { return this.props.finishedById; }
  get createdAt() { return this.props.createdAt; }
  get updatedAt() { return this.props.updatedAt; }
  get finishedAt() { return this.props.finishedAt; }

  get countedItems() {
    return this.props.items.filter((item) => item.countedQuantity !== null);
  }

  private assertOpen() {
    if (this.props.status !== InventoryCountStatus.OPEN) throw new BadRequestError("Esta contagem já foi encerrada.");
  }

  setCounts(counts: { productId: string; countedQuantity: number | null }[]) {
    this.assertOpen();
    for (const { productId, countedQuantity } of counts) {
      const item = this.props.items.find((i) => i.productId === productId);
      if (!item) throw new BadRequestError("Produto fora desta contagem.");
      if (countedQuantity !== null && (!Number.isInteger(countedQuantity) || countedQuantity < 0 || countedQuantity > 10_000_000)) {
        throw new BadRequestError("A quantidade contada deve ser um inteiro não negativo.");
      }
      item.countedQuantity = countedQuantity;
    }
    this.props.updatedAt = new Date();
  }

  /** Finaliza registrando o saldo do sistema de cada item contado (para o relatório da diferença). */
  finish(finishedById: string | null, currentStock: (productId: string) => number) {
    this.assertOpen();
    if (this.countedItems.length === 0) throw new BadRequestError("Lance a contagem de pelo menos um produto.");
    for (const item of this.props.items) {
      if (item.countedQuantity !== null) item.expectedQuantity = currentStock(item.productId);
    }
    this.props.status = InventoryCountStatus.FINISHED;
    this.props.finishedAt = new Date();
    this.props.finishedById = finishedById;
    this.props.updatedAt = new Date();
  }

  cancel() {
    this.assertOpen();
    this.props.status = InventoryCountStatus.CANCELED;
    this.props.updatedAt = new Date();
  }

  static start(props: { tenantId: string; establishmentId: string; productIds: string[]; notes?: string | null; createdById?: string | null }) {
    if (props.productIds.length === 0) throw new BadRequestError("Nenhum produto com controle de estoque para contar.");
    return new InventoryCount({
      tenantId: props.tenantId,
      establishmentId: props.establishmentId,
      status: InventoryCountStatus.OPEN,
      notes: props.notes?.trim().slice(0, 300) || null,
      items: props.productIds.map((productId) => ({ id: randomUUID(), productId, expectedQuantity: null, countedQuantity: null })),
      createdById: props.createdById ?? null,
      finishedById: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      finishedAt: null,
    });
  }

  static restore(props: Optional<IInventoryCountProps, never>, id: string) {
    return new InventoryCount(props, id);
  }
}
