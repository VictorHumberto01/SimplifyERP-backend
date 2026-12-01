import { DuplicateResourceError } from "@/core/errors/duplicate-resource-error";
import { BadRequestError } from "@/core/errors/bad-request.error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { ModuleKey } from "@prisma/client";
import { inject, injectable } from "tsyringe";
import { PAIRING_CODE_TTL_MS, PairingCode } from "../../cryptography/pairing-code";
import { Account } from "../../entities/account";
import { Workstation } from "../../entities/workstation";
import { AccountRole } from "../../entities/value-objects/role";
import { IAccountRepository } from "../../repositories/account-repository";
import { IEnabledModuleRepository } from "../../repositories/enabled-module-repository";
import { IWorkstationRepository } from "../../repositories/workstation-repository";
import { requireOwnerTenant } from "../team/team-service-helpers";

export interface IWorkstationDto {
  name: string;
  modules: ModuleKey[];
}

const MAX_WORKSTATIONS = 50;

/** O dono cadastra os computadores (estações), o que cada um carrega e faz o pareamento. */
@injectable()
export class WorkstationService {
  constructor(
    @inject("workstationRepository") private readonly workstationRepository: IWorkstationRepository,
    @inject("enabledModuleRepository") private readonly enabledModuleRepository: IEnabledModuleRepository,
    @inject("accountRepository") private readonly accountRepository: IAccountRepository,
  ) {}

  private async getOwned(tenantId: string, workstationId: string) {
    const workstation = await this.workstationRepository.getById(workstationId);
    if (!workstation || workstation.tenantId !== tenantId) {
      throw new ResourceNotFoundError("Estação de trabalho não encontrada.");
    }
    return workstation;
  }

  /** Só módulos liberados pela Simplify para este cliente podem ir para uma estação. */
  private async assertModulesAllowed(tenantId: string, modules: ModuleKey[]) {
    const rows = await this.enabledModuleRepository.listByTenantId(tenantId);
    const allowed = new Set(rows.filter((row) => row.allowed).map((row) => row.module));
    if (modules.some((module) => !allowed.has(module))) {
      throw new BadRequestError("A estação só pode carregar módulos liberados para o seu estabelecimento.");
    }
  }

  private async assertNameIsFree(tenantId: string, name: string, ignoreId?: string) {
    const existing = await this.workstationRepository.getByName(tenantId, name.trim());
    if (existing && existing.id !== ignoreId) {
      throw new DuplicateResourceError(`Já existe uma estação chamada "${existing.name}".`);
    }
  }

  async list(requester: Account) {
    const tenantId = requireOwnerTenant(requester);
    const [workstations, accounts] = await Promise.all([
      this.workstationRepository.listByTenantId(tenantId),
      this.accountRepository.listByTenantId(tenantId),
    ]);
    return { workstations, operators: accounts.filter((a) => a.role.value === AccountRole.OPERATOR) };
  }

  async create(requester: Account, data: IWorkstationDto) {
    const tenantId = requireOwnerTenant(requester);
    const existing = await this.workstationRepository.listByTenantId(tenantId);
    if (existing.length >= MAX_WORKSTATIONS) {
      throw new BadRequestError(`O limite é de ${MAX_WORKSTATIONS} estações por estabelecimento.`);
    }
    await this.assertNameIsFree(tenantId, data.name);
    await this.assertModulesAllowed(tenantId, data.modules);

    const workstation = Workstation.create({ tenantId, name: data.name, modules: data.modules });
    await this.workstationRepository.save(workstation);
    return { workstation };
  }

  async update(requester: Account, workstationId: string, data: Partial<IWorkstationDto>) {
    const tenantId = requireOwnerTenant(requester);
    const workstation = await this.getOwned(tenantId, workstationId);

    if (data.name !== undefined) {
      await this.assertNameIsFree(tenantId, data.name, workstation.id);
      workstation.rename(data.name);
    }
    if (data.modules !== undefined) {
      await this.assertModulesAllowed(tenantId, data.modules);
      workstation.setModules(data.modules);
    }

    await this.workstationRepository.save(workstation);
    return { workstation };
  }

  /** Excluir desconecta o computador; os operadores continuam existindo. */
  async delete(requester: Account, workstationId: string) {
    const tenantId = requireOwnerTenant(requester);
    const workstation = await this.getOwned(tenantId, workstationId);
    workstation.softDelete();
    await this.workstationRepository.save(workstation);
  }

  /**
   * Código de pareamento (como os "device codes" do Square): vale 48h e um
   * único computador. O computador atual só é substituído quando o código é usado.
   */
  async generatePairingCode(requester: Account, workstationId: string) {
    const tenantId = requireOwnerTenant(requester);
    const workstation = await this.getOwned(tenantId, workstationId);

    const code = PairingCode.generate();
    const expiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MS);
    workstation.startPairing(PairingCode.hash(code), expiresAt);
    await this.workstationRepository.save(workstation);

    return { workstation, code, expiresAt };
  }

  /** Desconecta o computador: o terminal volta para a tela de pareamento. */
  async unpair(requester: Account, workstationId: string) {
    const tenantId = requireOwnerTenant(requester);
    const workstation = await this.getOwned(tenantId, workstationId);
    workstation.unpair();
    await this.workstationRepository.save(workstation);
    return { workstation };
  }
}
