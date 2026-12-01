import { BadRequestError } from "@/core/errors/bad-request.error";

export interface IKitchenSettingsProps {
  establishmentId: string;
  tenantId: string;
  warningAfterMinutes: number;
  lateAfterMinutes: number;
  updatedAt: Date;
}

export const DEFAULT_WARNING_AFTER_MINUTES = 10;
export const DEFAULT_LATE_AFTER_MINUTES = 20;
const MAX_MINUTES = 240;

function assertMinutes(value: number, field: string) {
  if (!Number.isInteger(value) || value < 1 || value > MAX_MINUTES) {
    throw new BadRequestError(`${field} deve ser um número inteiro entre 1 e ${MAX_MINUTES} minutos.`);
  }
}

/**
 * Limites de tempo do kanban da cozinha, contados a partir da chegada do pedido:
 * passou de `warningAfterMinutes` o card fica em atenção; passou de
 * `lateAfterMinutes` fica atrasado (e toca o alerta de atraso).
 */
export class KitchenSettings {
  private constructor(private props: IKitchenSettingsProps) {}

  get establishmentId() { return this.props.establishmentId; }
  get tenantId() { return this.props.tenantId; }
  get warningAfterMinutes() { return this.props.warningAfterMinutes; }
  get lateAfterMinutes() { return this.props.lateAfterMinutes; }
  get updatedAt() { return this.props.updatedAt; }

  update(warningAfterMinutes: number, lateAfterMinutes: number) {
    KitchenSettings.validate(warningAfterMinutes, lateAfterMinutes);
    this.props.warningAfterMinutes = warningAfterMinutes;
    this.props.lateAfterMinutes = lateAfterMinutes;
    this.props.updatedAt = new Date();
  }

  private static validate(warning: number, late: number) {
    assertMinutes(warning, "O tempo de atenção");
    assertMinutes(late, "O tempo de atraso");
    if (warning >= late) {
      throw new BadRequestError("O tempo de atenção deve ser menor que o tempo de atraso.");
    }
  }

  static defaults(establishmentId: string, tenantId: string): KitchenSettings {
    return new KitchenSettings({
      establishmentId,
      tenantId,
      warningAfterMinutes: DEFAULT_WARNING_AFTER_MINUTES,
      lateAfterMinutes: DEFAULT_LATE_AFTER_MINUTES,
      updatedAt: new Date(),
    });
  }

  static restore(props: IKitchenSettingsProps): KitchenSettings {
    return new KitchenSettings(props);
  }
}
