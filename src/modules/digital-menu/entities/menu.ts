import { BaseEntity } from "@/core/entities/base-entity";
import { BadRequestError } from "@/core/errors/bad-request.error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { Optional } from "@/core/types/optional";
import { MenuPublished } from "../events/menu-published.event";
import { IMenuItemChanges, MenuItem } from "./menu-item";
import { Price } from "./value-objects/price";

export interface IMenuProps {
  tenantId: string;
  establishmentId: string;
  publishedAt: Date | null;
  items: MenuItem[];
  createdAt: Date;
  updatedAt: Date;
}

export interface INewMenuItem {
  name: string;
  description?: string | null;
  category?: string | null;
  priceCents: number;
  available?: boolean;
}

const MAX_ITEMS = 500;

/** Aggregate root do cardápio: um por estabelecimento, contém os itens. */
export class Menu extends BaseEntity<IMenuProps> {
  get tenantId() { return this.props.tenantId; }
  get establishmentId() { return this.props.establishmentId; }
  get publishedAt() { return this.props.publishedAt; }
  get isPublished() { return this.props.publishedAt !== null; }
  get createdAt() { return this.props.createdAt; }
  get updatedAt() { return this.props.updatedAt; }

  /** Itens ordenados por posição e depois por data de criação. */
  get items(): MenuItem[] {
    return [...this.props.items].sort(
      (a, b) => a.position - b.position || a.createdAt.getTime() - b.createdAt.getTime(),
    );
  }

  get availableItems(): MenuItem[] {
    return this.items.filter((item) => item.available);
  }

  findItem(itemId: string): MenuItem | undefined {
    return this.props.items.find((item) => item.id === itemId);
  }

  private getItemOrFail(itemId: string): MenuItem {
    const item = this.findItem(itemId);
    if (!item) throw new ResourceNotFoundError("Item do cardápio não encontrado.");
    return item;
  }

  private touch() {
    this.props.updatedAt = new Date();
  }

  addItem(data: INewMenuItem): MenuItem {
    if (this.props.items.length >= MAX_ITEMS) {
      throw new BadRequestError(`O cardápio pode ter no máximo ${MAX_ITEMS} itens.`);
    }

    const nextPosition = this.props.items.reduce((max, item) => Math.max(max, item.position), -1) + 1;
    const item = MenuItem.create({
      name: data.name,
      description: data.description ?? null,
      category: data.category ?? null,
      price: Price.fromCents(data.priceCents),
      available: data.available ?? true,
      position: nextPosition,
    });

    this.props.items.push(item);
    this.touch();
    return item;
  }

  updateItem(itemId: string, changes: IMenuItemChanges): MenuItem {
    const item = this.getItemOrFail(itemId);
    item.update(changes);
    this.touch();
    return item;
  }

  removeItem(itemId: string) {
    this.getItemOrFail(itemId);
    this.props.items = this.props.items.filter((item) => item.id !== itemId);
    this.touch();
  }

  publish() {
    if (this.availableItems.length === 0) {
      throw new BadRequestError("Cadastre pelo menos um item disponível antes de publicar o cardápio.");
    }

    this.props.publishedAt = new Date();
    this.touch();
    this.addDomainEvent(new MenuPublished(this.id, this.tenantId, this.establishmentId));
  }

  unpublish() {
    this.props.publishedAt = null;
    this.touch();
  }

  static create(props: Optional<IMenuProps, "publishedAt" | "items" | "createdAt" | "updatedAt">, id?: string) {
    return new Menu(
      {
        ...props,
        publishedAt: props.publishedAt ?? null,
        items: props.items ?? [],
        createdAt: props.createdAt ?? new Date(),
        updatedAt: props.updatedAt ?? new Date(),
      },
      id,
    );
  }
}
