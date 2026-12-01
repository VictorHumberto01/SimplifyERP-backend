import { Account } from "@/modules/core/entities/account";

export class AccountPresenter {
  static toHttp(account: Account) {
    return {
      id: account.id,
      name: account.name,
      email: account.email.value,
      role: account.role.value,
      mustChangePassword: account.mustChangePassword,
      mfaEnabled: account.mfaEnabled,
      hasPin: account.hasPin,
      tenantId: account.tenantId,
      createdAt: account.createdAt,
      updatedAt: account.updatedAt,
    };
  }
}
