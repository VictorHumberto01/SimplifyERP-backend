import { ForbiddenError } from "@/core/errors/forbidden-error";
import { Account } from "../../entities/account";

export function requireStaff(requester: Account) {
  if (!requester.role.isStaff()) {
    throw new ForbiddenError("Só a equipe da Simplify pode realizar essa ação.");
  }
}

export function requireSuperAdmin(requester: Account) {
  if (!requester.role.isSuperAdmin()) {
    throw new ForbiddenError("Só o super admin pode realizar essa ação.");
  }
}
