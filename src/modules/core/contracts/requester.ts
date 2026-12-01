import { Account } from "../entities/account";
import { AccountRole } from "../entities/value-objects/role";

/**
 * Quem está chamando, do ponto de vista dos outros módulos. Eles recebem este
 * DTO em vez da entidade `Account` do Core.
 */
export interface IRequester {
  accountId: string;
  tenantId: string | null;
  /** Dono do estabelecimento: configura cardápio, mesas, alertas da cozinha. */
  canManageEstablishment: boolean;
  /** Estação (terminal) em que a sessão foi aberta; null no painel. */
  workstationId: string | null;
}

export function toRequester(account: Account, workstationId: string | null = null): IRequester {
  return {
    accountId: account.id,
    tenantId: account.tenantId,
    canManageEstablishment: account.role.value === AccountRole.OWNER,
    workstationId,
  };
}
