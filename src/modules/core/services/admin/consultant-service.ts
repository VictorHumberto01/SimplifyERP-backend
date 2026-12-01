import { inject, injectable } from "tsyringe";
import { Account } from "../../entities/account";
import { AccountRole } from "../../entities/value-objects/role";
import { IAccountRepository } from "../../repositories/account-repository";
import { CreateAccountUseCase } from "../../use-cases/account/create-account.use-case";
import { requireSuperAdmin } from "./staff-guards";

export interface ICreateConsultantDto {
  name: string;
  email: string;
  password: string;
}

/** Super admin cadastra os consultores da Simplify (sem tenant). */
@injectable()
export class ConsultantService {
  constructor(
    @inject(CreateAccountUseCase) private readonly createAccountUseCase: CreateAccountUseCase,
    @inject("accountRepository") private readonly accountRepository: IAccountRepository,
  ) {}

  async list(requester: Account) {
    requireSuperAdmin(requester);
    const accounts = await this.accountRepository.list({ role: AccountRole.CONSULTANT }, { page: 1, limit: 200 });
    return { accounts };
  }

  async create(requester: Account, data: ICreateConsultantDto) {
    requireSuperAdmin(requester);
    return this.createAccountUseCase.execute({
      ...data,
      role: AccountRole.CONSULTANT,
      tenantId: null,
      mustChangePassword: true,
    });
  }
}
