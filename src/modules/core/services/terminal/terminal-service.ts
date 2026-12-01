import { DomainEvents } from "@/core/events/domain-events";
import { TokenType } from "@/core/enums/token-type";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { UnauthorizedError } from "@/core/errors/unauthorized-error";
import { inject, injectable } from "tsyringe";
import { CoreGateway } from "../../contracts/core-gateway";
import { PairingCode } from "../../cryptography/pairing-code";
import { PinHasher } from "../../cryptography/pin-hasher";
import { Account } from "../../entities/account";
import { AccountRole } from "../../entities/value-objects/role";
import { AccountLoggedInEvent } from "../../events/account-logged-in.event";
import { IAccountRepository } from "../../repositories/account-repository";
import { IWorkstationRepository } from "../../repositories/workstation-repository";
import { ListEnabledModulesUseCase } from "../../use-cases/module/list-enabled-modules.use-case";
import { CreateSessionUseCase } from "../../use-cases/session/create-session.use-case";
import { GenerateTokenUseCase } from "../../use-cases/token/generate-token.use-case";

const NOT_PAIRED = "Este computador não está pareado com uma estação de trabalho.";

/**
 * Lado do computador da estação (sem login de e-mail): pareamento com código,
 * descrição da estação e entrada do operador por PIN.
 */
@injectable()
export class TerminalService {
  constructor(
    @inject("workstationRepository") private readonly workstationRepository: IWorkstationRepository,
    @inject("accountRepository") private readonly accountRepository: IAccountRepository,
    @inject(CoreGateway) private readonly coreGateway: CoreGateway,
    @inject(ListEnabledModulesUseCase) private readonly listEnabledModules: ListEnabledModulesUseCase,
    @inject(GenerateTokenUseCase) private readonly generateTokenUseCase: GenerateTokenUseCase,
    @inject(CreateSessionUseCase) private readonly createSessionUseCase: CreateSessionUseCase,
  ) {}

  private async requireWorkstation(deviceToken: string | undefined) {
    const workstation = deviceToken
      ? await this.workstationRepository.getByDeviceTokenHash(PairingCode.hashDeviceToken(deviceToken))
      : null;
    if (!workstation) throw new UnauthorizedError(NOT_PAIRED);
    return workstation;
  }

  /** Troca o código gerado no painel por um token de dispositivo de longa duração. */
  async pair(code: string) {
    const workstation = await this.workstationRepository.getByPairingCodeHash(PairingCode.hash(code));
    if (!workstation || !workstation.isPairingCodeValid()) {
      throw new ResourceNotFoundError("Código inválido ou expirado. Gere um novo código no painel do restaurante.");
    }

    const deviceToken = PairingCode.generateDeviceToken();
    workstation.completePairing(PairingCode.hashDeviceToken(deviceToken));
    await this.workstationRepository.save(workstation);

    return { deviceToken, ...(await this.describe(deviceToken)) };
  }

  /** O que a tela do terminal precisa saber: estação, restaurante e módulos ativos que ela carrega. */
  async describe(deviceToken: string | undefined) {
    const workstation = await this.requireWorkstation(deviceToken);
    const [establishment, { modules }] = await Promise.all([
      this.coreGateway.getPrimaryEstablishment(workstation.tenantId),
      this.listEnabledModules.execute({ tenantId: workstation.tenantId }),
    ]);
    await this.workstationRepository.touchLastSeen(workstation.id);

    return {
      workstation,
      establishmentName: establishment?.name ?? "",
      modules: modules.filter((m) => m.active && workstation.hasModule(m.module)).map((m) => m.module),
    };
  }

  /** Operador digita o PIN no computador pareado: abre uma sessão presa a esta estação. */
  async loginWithPin(deviceToken: string | undefined, pin: string, context: { userAgent?: string | null; ip?: string | null }) {
    const workstation = await this.requireWorkstation(deviceToken);

    let account: Account | null = null;
    try {
      account = await this.accountRepository.getByPinHash(workstation.tenantId, PinHasher.hash(workstation.tenantId, pin));
    } catch {
      account = null; // PIN em formato inválido conta como PIN errado
    }
    if (!account || account.role.value !== AccountRole.OPERATOR || !workstation.allowsOperator(account.id)) {
      throw new UnauthorizedError("PIN inválido para esta estação.");
    }

    const tokenBase = { userId: account.id, version: account.passwordResetVersion, workstationId: workstation.id };
    const { token: accessToken } = this.generateTokenUseCase.execute({ ...tokenBase, type: TokenType.ACCESS });
    const { token: refreshToken, expiresAt } = this.generateTokenUseCase.execute({ ...tokenBase, type: TokenType.REFRESH });
    await this.createSessionUseCase.execute({ accountId: account.id, refreshToken, expiresAt, ...context });

    DomainEvents.dispatchImmediate(new AccountLoggedInEvent(account.id, account.email.value));
    return { account, workstation, accessToken, refreshToken };
  }
}
