import { BaseEntity } from "@/core/entities/base-entity";
import { BadRequestError } from "@/core/errors/bad-request.error";
import { Optional } from "@/core/types/optional";
import { ModuleKey } from "@prisma/client";

export interface IWorkstationProps {
  tenantId: string;
  name: string;
  modules: ModuleKey[];
  /** Operadores que podem entrar (com PIN) nesta estação. */
  operatorIds: string[];
  pairingCodeHash: string | null;
  pairingCodeExpiresAt: Date | null;
  deviceTokenHash: string | null;
  pairedAt: Date | null;
  lastSeenAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

function requireName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 40) {
    throw new BadRequestError("O nome da estação deve ter entre 2 e 40 caracteres.");
  }
  return trimmed;
}

function normalizeModules(modules: ModuleKey[]): ModuleKey[] {
  const unique = [...new Set(modules)].filter((module) => module !== ModuleKey.CORE);
  if (unique.length === 0) {
    throw new BadRequestError("Escolha pelo menos um módulo para a estação.");
  }
  return unique;
}

/**
 * Estação de trabalho = um computador do restaurante (ex. "Caixa 1", "Cozinha")
 * que carrega um ou mais módulos. Segue o modelo de PDVs como Square/Toast/Odoo:
 * o admin pareia o computador uma vez com um código; no dia a dia o operador só
 * digita o PIN dele para usar a estação.
 */
export class Workstation extends BaseEntity<IWorkstationProps> {
  get tenantId() { return this.props.tenantId; }
  get name() { return this.props.name; }
  get modules() { return [...this.props.modules]; }
  get operatorIds() { return [...this.props.operatorIds]; }
  get pairingCodeHash() { return this.props.pairingCodeHash; }
  get pairingCodeExpiresAt() { return this.props.pairingCodeExpiresAt; }
  get deviceTokenHash() { return this.props.deviceTokenHash; }
  get pairedAt() { return this.props.pairedAt; }
  get lastSeenAt() { return this.props.lastSeenAt; }
  get isPaired() { return this.props.deviceTokenHash !== null; }
  get createdAt() { return this.props.createdAt; }
  get updatedAt() { return this.props.updatedAt; }
  get deletedAt() { return this.props.deletedAt; }

  private touch() {
    this.props.updatedAt = new Date();
  }

  hasModule(module: ModuleKey) {
    return this.props.modules.includes(module);
  }

  allowsOperator(accountId: string) {
    return this.props.operatorIds.includes(accountId);
  }

  rename(name: string) {
    this.props.name = requireName(name);
    this.touch();
  }

  setModules(modules: ModuleKey[]) {
    this.props.modules = normalizeModules(modules);
    this.touch();
  }

  allowOperator(accountId: string) {
    if (!this.allowsOperator(accountId)) this.props.operatorIds.push(accountId);
    this.touch();
  }

  removeOperator(accountId: string) {
    this.props.operatorIds = this.props.operatorIds.filter((id) => id !== accountId);
    this.touch();
  }

  /** Novo código de pareamento. O computador atual continua pareado até o código ser usado. */
  startPairing(codeHash: string, expiresAt: Date) {
    this.props.pairingCodeHash = codeHash;
    this.props.pairingCodeExpiresAt = expiresAt;
    this.touch();
  }

  isPairingCodeValid(now = new Date()) {
    return (
      this.props.pairingCodeHash !== null &&
      this.props.pairingCodeExpiresAt !== null &&
      this.props.pairingCodeExpiresAt.getTime() > now.getTime()
    );
  }

  /** Código usado: este computador passa a ser a estação (o anterior, se houver, é desconectado). */
  completePairing(deviceTokenHash: string) {
    this.props.deviceTokenHash = deviceTokenHash;
    this.props.pairedAt = new Date();
    this.props.lastSeenAt = new Date();
    this.props.pairingCodeHash = null;
    this.props.pairingCodeExpiresAt = null;
    this.touch();
  }

  unpair() {
    this.props.deviceTokenHash = null;
    this.props.pairedAt = null;
    this.props.pairingCodeHash = null;
    this.props.pairingCodeExpiresAt = null;
    this.touch();
  }

  markSeen() {
    this.props.lastSeenAt = new Date();
  }

  softDelete() {
    this.unpair();
    this.props.deletedAt = new Date();
  }

  static create(
    props: Optional<
      IWorkstationProps,
      | "operatorIds"
      | "pairingCodeHash"
      | "pairingCodeExpiresAt"
      | "deviceTokenHash"
      | "pairedAt"
      | "lastSeenAt"
      | "createdAt"
      | "updatedAt"
      | "deletedAt"
    >,
    id?: string,
  ) {
    return new Workstation(
      {
        ...props,
        name: requireName(props.name),
        modules: normalizeModules(props.modules),
        operatorIds: [...new Set(props.operatorIds ?? [])],
        pairingCodeHash: props.pairingCodeHash ?? null,
        pairingCodeExpiresAt: props.pairingCodeExpiresAt ?? null,
        deviceTokenHash: props.deviceTokenHash ?? null,
        pairedAt: props.pairedAt ?? null,
        lastSeenAt: props.lastSeenAt ?? null,
        createdAt: props.createdAt ?? new Date(),
        updatedAt: props.updatedAt ?? new Date(),
        deletedAt: props.deletedAt ?? null,
      },
      id,
    );
  }
}
