import { BadRequestError } from "@/core/errors/bad-request.error";
import { DuplicateResourceError } from "@/core/errors/duplicate-resource-error";
import { ForbiddenError } from "@/core/errors/forbidden-error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { randomBytes, randomUUID } from "crypto";
import { inject, injectable } from "tsyringe";
import { PinHasher } from "../../cryptography/pin-hasher";
import { Account } from "../../entities/account";
import { AccountRole } from "../../entities/value-objects/role";
import { IAccountRepository } from "../../repositories/account-repository";
import { IWorkstationRepository } from "../../repositories/workstation-repository";
import { CreateAccountUseCase } from "../../use-cases/account/create-account.use-case";
import { RevokeAllSessionsUseCase } from "../../use-cases/session/revoke-all-sessions.use-case";
import { requireOwnerTenant } from "./team-service-helpers";

export interface ICreateOperatorDto {
  name: string;
  pin: string;
  workstationIds: string[];
}

export interface IUpdateOperatorDto {
  name?: string;
  pin?: string;
  workstationIds?: string[];
}

/**
 * Operadores (caixa, cozinha...) não têm e-mail nem senha: entram no terminal
 * pareado com um PIN numérico, único no restaurante — como o passcode do
 * Square/Toast ou o PIN do Odoo POS.
 *
 * A tabela de usuários exige e-mail, então o operador recebe um endereço interno
 * não entregável (TLD reservado `.invalid`) e uma senha aleatória descartada; o
 * login por e-mail é recusado para operadores (CredentialsLoginService).
 */
@injectable()
export class OperatorService {
  constructor(
    @inject("accountRepository") private readonly accountRepository: IAccountRepository,
    @inject("workstationRepository") private readonly workstationRepository: IWorkstationRepository,
    @inject(CreateAccountUseCase) private readonly createAccountUseCase: CreateAccountUseCase,
    @inject(RevokeAllSessionsUseCase) private readonly revokeAllSessionsUseCase: RevokeAllSessionsUseCase,
  ) {}

  private async getOperator(tenantId: string, accountId: string) {
    const account = await this.accountRepository.getById(accountId);
    // Conta de outro tenant responde 404, não 403: não revela que ela existe.
    if (!account || account.tenantId !== tenantId) {
      throw new ResourceNotFoundError("Operador não encontrado.");
    }
    if (account.role.value !== AccountRole.OPERATOR) {
      throw new ForbiddenError("Só operadores podem ser gerenciados aqui.");
    }
    return account;
  }

  private async pinHashFor(tenantId: string, pin: string, ignoreAccountId?: string) {
    const pinHash = PinHasher.hash(tenantId, pin);
    const owner = await this.accountRepository.getByPinHash(tenantId, pinHash);
    if (owner && owner.id !== ignoreAccountId) {
      throw new DuplicateResourceError("Este PIN já é usado por outro operador. Escolha outro.");
    }
    return pinHash;
  }

  private async assertWorkstationsExist(tenantId: string, workstationIds: string[]) {
    const workstations = await this.workstationRepository.listByTenantId(tenantId);
    if (workstationIds.some((id) => !workstations.some((w) => w.id === id))) {
      throw new BadRequestError("Estação de trabalho inválida.");
    }
  }

  /** Sincroniza em quais estações o operador pode entrar. */
  private async syncWorkstations(tenantId: string, accountId: string, workstationIds: string[]) {
    const workstations = await this.workstationRepository.listByTenantId(tenantId);
    const wanted = new Set(workstationIds);
    const unknown = workstationIds.filter((id) => !workstations.some((w) => w.id === id));
    if (unknown.length > 0) throw new BadRequestError("Estação de trabalho inválida.");

    for (const workstation of workstations) {
      const shouldAllow = wanted.has(workstation.id);
      if (shouldAllow === workstation.allowsOperator(accountId)) continue;
      if (shouldAllow) workstation.allowOperator(accountId);
      else workstation.removeOperator(accountId);
      await this.workstationRepository.save(workstation);
    }
  }

  async create(requester: Account, data: ICreateOperatorDto) {
    const tenantId = requireOwnerTenant(requester);
    const pinHash = await this.pinHashFor(tenantId, data.pin);

    // Valida as estações antes de criar a conta, e cria a conta já com o PIN:
    // uma falha no meio nunca deixa um operador "órfão" sem PIN.
    await this.assertWorkstationsExist(tenantId, data.workstationIds);
    const { account } = await this.createAccountUseCase.execute({
      name: data.name,
      email: `operador-${randomUUID()}@terminal.invalid`,
      // Senha aleatória que ninguém usa (operador entra por PIN); o sufixo garante a regra de senha.
      password: `${randomBytes(24).toString("base64url")}Aa1`,
      role: AccountRole.OPERATOR,
      tenantId,
      mustChangePassword: false,
      pinHash,
    });
    await this.syncWorkstations(tenantId, account.id, data.workstationIds);

    return { account };
  }

  async update(requester: Account, accountId: string, data: IUpdateOperatorDto) {
    const tenantId = requireOwnerTenant(requester);
    const account = await this.getOperator(tenantId, accountId);

    if (data.name !== undefined) account.rename(data.name.trim());
    if (data.pin !== undefined) account.setPinHash(await this.pinHashFor(tenantId, data.pin, account.id));
    await this.accountRepository.save(account);

    if (data.workstationIds !== undefined) {
      await this.syncWorkstations(tenantId, account.id, data.workstationIds);
    }
    // PIN novo: quem estava usando o PIN antigo num terminal é desconectado.
    if (data.pin !== undefined) await this.revokeAllSessionsUseCase.execute(account.id);

    return { account };
  }

  async remove(requester: Account, accountId: string) {
    const tenantId = requireOwnerTenant(requester);
    const account = await this.getOperator(tenantId, accountId);

    await this.syncWorkstations(tenantId, account.id, []);
    account.clearPin(); // o PIN volta a ficar disponível para outro operador
    account.softDelete();
    await this.accountRepository.save(account);
    await this.revokeAllSessionsUseCase.execute(account.id);
  }
}
