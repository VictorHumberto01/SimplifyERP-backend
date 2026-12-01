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
}

export function toRequester(account: Account): IRequester {
  return {
    accountId: account.id,
    tenantId: account.tenantId,
    canManageEstablishment: account.role.value === AccountRole.OWNER,
  };
}
