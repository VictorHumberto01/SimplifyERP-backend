import { BaseEntity } from "@/core/entities/base-entity";
import { Optional } from "@/core/types/optional";
import { ModuleKey } from "@prisma/client";

export interface IEnabledModuleProps {
  tenantId: string;
  module: ModuleKey;
  allowed: boolean;
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class EnabledModule extends BaseEntity<IEnabledModuleProps> {
  get tenantId() {
    return this.props.tenantId;
  }

  get module() {
    return this.props.module;
  }

  /** Liberado pela Simplify para este cliente. */
  get allowed() {
    return this.props.allowed;
  }

  /** Ligado pelo dono do restaurante. */
  get enabled() {
    return this.props.enabled;
  }

  /** O módulo só funciona se estiver liberado E ligado. */
  get active() {
    return this.props.allowed && this.props.enabled;
  }

  setAllowed(allowed: boolean) {
    this.props.allowed = allowed;
    this.props.updatedAt = new Date();
  }

  get createdAt() {
    return this.props.createdAt;
  }

  get updatedAt() {
    return this.props.updatedAt;
  }

  setEnabled(enabled: boolean) {
    this.props.enabled = enabled;
    this.props.updatedAt = new Date();
  }

  static create(props: Optional<IEnabledModuleProps, "allowed" | "enabled" | "createdAt" | "updatedAt">, id?: string) {
    return new EnabledModule(
      {
        ...props,
        allowed: props.allowed ?? false,
        enabled: props.enabled ?? true,
        createdAt: props.createdAt ?? new Date(),
        updatedAt: props.updatedAt ?? new Date(),
      },
      id,
    );
  }
}
