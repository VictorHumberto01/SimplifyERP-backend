import { BaseEntity } from "@/core/entities/base-entity";
import { BadRequestError } from "@/core/errors/bad-request.error";
import { Optional } from "@/core/types/optional";
import { Price } from "./value-objects/price";

export interface IMenuItemProps {
  name: string;
  description: string | null;
  category: string | null;
  price: Price;
  available: boolean;
  position: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IMenuItemChanges {
  name?: string;
  description?: string | null;
  category?: string | null;
  priceCents?: number;
  available?: boolean;
  position?: number;
}

function cleanText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function requireName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length < 2) throw new BadRequestError("O nome do item deve ter pelo menos 2 caracteres.");
  return trimmed;
}

export class MenuItem extends BaseEntity<IMenuItemProps> {
  get name() { return this.props.name; }
  get description() { return this.props.description; }
  get category() { return this.props.category; }
  get price() { return this.props.price; }
  get available() { return this.props.available; }
  get position() { return this.props.position; }
  get createdAt() { return this.props.createdAt; }
  get updatedAt() { return this.props.updatedAt; }

  update(changes: IMenuItemChanges) {
    if (changes.name !== undefined) this.props.name = requireName(changes.name);
    if (changes.description !== undefined) this.props.description = cleanText(changes.description);
    if (changes.category !== undefined) this.props.category = cleanText(changes.category);
    if (changes.priceCents !== undefined) this.props.price = Price.fromCents(changes.priceCents);
    if (changes.available !== undefined) this.props.available = changes.available;
    if (changes.position !== undefined) this.props.position = changes.position;
    this.props.updatedAt = new Date();
  }

  static create(
    props: Optional<IMenuItemProps, "description" | "category" | "available" | "position" | "createdAt" | "updatedAt">,
    id?: string,
  ) {
    return new MenuItem(
      {
        ...props,
        name: requireName(props.name),
        description: cleanText(props.description),
        category: cleanText(props.category),
        available: props.available ?? true,
        position: props.position ?? 0,
        createdAt: props.createdAt ?? new Date(),
        updatedAt: props.updatedAt ?? new Date(),
      },
      id,
    );
  }
}
