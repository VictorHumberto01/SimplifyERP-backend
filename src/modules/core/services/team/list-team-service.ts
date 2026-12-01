import { BadRequestError } from "@/core/errors/bad-request.error";
import { inject, injectable } from "tsyringe";
import { Account } from "../../entities/account";
import { IAccountRepository } from "../../repositories/account-repository";

@injectable()
export class ListTeamService {
  constructor(
    @inject("accountRepository")
    private readonly accountRepository: IAccountRepository,
  ) {}

  async execute(requester: Account) {
    if (!requester.tenantId) {
      throw new BadRequestError("Esta conta não está associada a um estabelecimento.");
    }

    const accounts = await this.accountRepository.listByTenantId(requester.tenantId);
    return { accounts };
  }
}
