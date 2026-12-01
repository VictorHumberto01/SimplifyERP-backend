import { BaseEntity } from "@/core/entities/base-entity";
import { BadRequestError } from "@/core/errors/bad-request.error";
import { Optional } from "@/core/types/optional";
import { QrCodeToken } from "./value-objects/qr-code-token";

export interface ITableProps {
  tenantId: string;
  establishmentId: string;
  label: string;
  qrCodeToken: QrCodeToken;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

function requireLabel(label: string): string {
  const trimmed = label.trim();
  if (!trimmed || trimmed.length > 30) {
    throw new BadRequestError("O nome da mesa deve ter entre 1 e 30 caracteres.");
  }
  return trimmed;
}

/** Mesa física do estabelecimento — cada uma tem seu próprio QR Code. */
export class Table extends BaseEntity<ITableProps> {
  get tenantId() { return this.props.tenantId; }
  get establishmentId() { return this.props.establishmentId; }
  get label() { return this.props.label; }
  get qrCodeToken() { return this.props.qrCodeToken; }
  get createdAt() { return this.props.createdAt; }
  get updatedAt() { return this.props.updatedAt; }
  get deletedAt() { return this.props.deletedAt; }

  rename(label: string) {
    this.props.label = requireLabel(label);
    this.props.updatedAt = new Date();
  }

  /** Invalida o QR Code impresso (ex. foi fotografado/compartilhado indevidamente). */
  regenerateQrCode() {
    this.props.qrCodeToken = QrCodeToken.generate();
    this.props.updatedAt = new Date();
  }

  softDelete() {
    this.props.deletedAt = new Date();
    this.props.updatedAt = new Date();
  }

  static create(
    props: Optional<ITableProps, "qrCodeToken" | "createdAt" | "updatedAt" | "deletedAt">,
    id?: string,
  ) {
    return new Table(
      {
        ...props,
        label: requireLabel(props.label),
        qrCodeToken: props.qrCodeToken ?? QrCodeToken.generate(),
        createdAt: props.createdAt ?? new Date(),
        updatedAt: props.updatedAt ?? new Date(),
        deletedAt: props.deletedAt ?? null,
      },
      id,
    );
  }
}
