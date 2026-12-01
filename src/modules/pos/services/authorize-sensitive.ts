import { ForbiddenError } from "@/core/errors/forbidden-error";
import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { IRequester } from "@/modules/core/contracts/requester";

/**
 * Autorização de supervisor para ações sensíveis do caixa (cancelar venda,
 * estornar pagamento, sangria): o admin logado no painel passa direto; nos
 * terminais é preciso o PIN do administrador. Devolve quem autorizou.
 */
export async function authorizeSensitive(
  coreGateway: CoreGateway,
  requester: IRequester,
  adminPin: string | null | undefined,
  action: string,
) {
  if (requester.canManageEstablishment) return requester.accountId;
  if (!adminPin || !requester.tenantId) {
    throw new ForbiddenError(`${action} precisa ser autorizado com o PIN do administrador.`);
  }
  const admin = await coreGateway.verifyAdminPin(requester.tenantId, adminPin);
  if (!admin) throw new ForbiddenError("PIN de administrador inválido.");
  return admin.accountId;
}
