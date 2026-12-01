import { BaseEntity } from "@/core/entities/base-entity";
import { BadRequestError } from "@/core/errors/bad-request.error";
import { Optional } from "@/core/types/optional";

export interface ISupplierProps {
  tenantId: string;
  establishmentId: string;
  name: string;
  document: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export type ISupplierChanges = Partial<Pick<ISupplierProps, "name" | "document" | "contactName" | "email" | "phone" | "notes" | "active">>;

const text = (value: string | null | undefined, max: number, label: string) => {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  if (trimmed.length > max) throw new BadRequestError(`${label} deve ter no máximo ${max} caracteres.`);
  return trimmed;
};

/** Fornecedor: de quem o negócio compra (entradas de mercadoria, sugestão de compra). */
export class Supplier extends BaseEntity<ISupplierProps> {
  get tenantId() { return this.props.tenantId; }
  get establishmentId() { return this.props.establishmentId; }
  get name() { return this.props.name; }
  get document() { return this.props.document; }
  get contactName() { return this.props.contactName; }
  get email() { return this.props.email; }
  get phone() { return this.props.phone; }
  get notes() { return this.props.notes; }
  get active() { return this.props.active; }
  get createdAt() { return this.props.createdAt; }
  get deletedAt() { return this.props.deletedAt; }

  private static normalize<T extends Partial<ISupplierProps>>(props: T): T {
    const name = props.name?.trim() ?? "";
    if (name.length < 2 || name.length > 80) throw new BadRequestError("O nome do fornecedor deve ter entre 2 e 80 caracteres.");
    const document = props.document?.replace(/\D/g, "") || null;
    if (document && document.length !== 11 && document.length !== 14) {
      throw new BadRequestError("Informe um CPF (11 dígitos) ou CNPJ (14 dígitos).");
    }
    const email = text(props.email, 120, "O e-mail");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestError("E-mail do fornecedor inválido.");
    return {
      ...props,
      name,
      document,
      email,
      contactName: text(props.contactName, 80, "O contato"),
      phone: text(props.phone, 30, "O telefone"),
      notes: text(props.notes, 300, "A observação"),
    };
  }

  update(changes: ISupplierChanges) {
    Object.assign(this.props, Supplier.normalize({ ...this.props, ...changes }), { updatedAt: new Date() });
  }

  softDelete() {
    this.props.deletedAt = new Date();
    this.props.active = false;
  }

  static create(
    props: Optional<ISupplierProps, "document" | "contactName" | "email" | "phone" | "notes" | "active" | "createdAt" | "updatedAt" | "deletedAt">,
    id?: string,
  ) {
    const base: ISupplierProps = {
      ...props,
      document: props.document ?? null,
      contactName: props.contactName ?? null,
      email: props.email ?? null,
      phone: props.phone ?? null,
      notes: props.notes ?? null,
      active: props.active ?? true,
      createdAt: props.createdAt ?? new Date(),
      updatedAt: props.updatedAt ?? new Date(),
      deletedAt: props.deletedAt ?? null,
    };
    return new Supplier(id ? base : Supplier.normalize(base), id);
  }
}
