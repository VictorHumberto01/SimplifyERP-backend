import { Account } from "@/modules/core/entities/account";
import { AccountRole } from "@/modules/core/entities/value-objects/role";

export class TeamMemberPresenter {
  static toHttp(account: Account) {
    const isOperator = account.role.value === AccountRole.OPERATOR;
    return {
      id: account.id,
      name: account.name,
      // Operadores entram por PIN; o e-mail deles é só um identificador interno.
      email: isOperator ? null : account.email.value,
      role: account.role.value,
      hasPin: account.hasPin,
      mustChangePassword: isOperator ? false : account.mustChangePassword,
      createdAt: account.createdAt,
    };
  }
}
