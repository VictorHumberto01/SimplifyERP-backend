import { BadRequestError } from "@/core/errors/bad-request.error";
import { ForbiddenError } from "@/core/errors/forbidden-error";
import { Account } from "../../entities/account";
import { AccountRole } from "../../entities/value-objects/role";

/** Só o dono do tenant gerencia a equipe do próprio estabelecimento. */
export function requireOwnerTenant(requester: Account): string {
  if (requester.role.value !== AccountRole.OWNER) {
    throw new ForbiddenError("Só o dono do estabelecimento pode gerenciar a equipe.");
  }
  if (!requester.tenantId) {
    throw new BadRequestError("Esta conta não está associada a um estabelecimento.");
  }
  return requester.tenantId;
}
