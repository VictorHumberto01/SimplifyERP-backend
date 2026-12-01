import { DuplicateResourceError } from "@/core/errors/duplicate-resource-error";
import { inject, injectable } from "tsyringe";
import { PinHasher } from "../../cryptography/pin-hasher";
import { Account } from "../../entities/account";
import { IAccountRepository } from "../../repositories/account-repository";
import { requireOwnerTenant } from "./team-service-helpers";

/**
 * PIN de administrador: autoriza ações sensíveis nos terminais (ex. cancelar
 * venda). Não abre sessão em estação. Compartilha o espaço de PINs com os
 * operadores do negócio, então nunca pode coincidir com o PIN de um operador.
 */
@injectable()
export class AdminPinService {
  constructor(@inject("accountRepository") private readonly accountRepository: IAccountRepository) {}

  async set(requester: Account, pin: string) {
    const tenantId = requireOwnerTenant(requester);
    const pinHash = PinHasher.hash(tenantId, pin);
    const owner = await this.accountRepository.getByPinHash(tenantId, pinHash);
    if (owner && owner.id !== requester.id) {
      throw new DuplicateResourceError("Este PIN já é usado por um operador. Escolha outro.");
    }

    const account = (await this.accountRepository.getById(requester.id)) ?? requester;
    account.setPinHash(pinHash);
    await this.accountRepository.save(account);
    return { account };
  }
}
