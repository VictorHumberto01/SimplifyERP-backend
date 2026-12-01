import { ForbiddenError } from "@/core/errors/forbidden-error";
import { ModuleKey } from "@prisma/client";
import { inject, injectable } from "tsyringe";
import { IEnabledModuleRepository } from "../repositories/enabled-module-repository";
import { IEstablishmentRepository } from "../repositories/establishment-repository";
import { IWorkstationRepository } from "../repositories/workstation-repository";
import { IAccountRepository } from "../repositories/account-repository";
import { PinHasher } from "../cryptography/pin-hasher";
import { AccountRole } from "../entities/value-objects/role";

/** Quem quer usar um módulo: a conta, o tenant, o papel e (no terminal) a estação. */
export interface IModuleAccessRequest {
  accountId: string;
  tenantId: string;
  role: string;
  /** Estação do terminal em que o operador entrou (claim da sessão). */
  workstationId: string | null;
}

export interface IEstablishmentSummary {
  id: string;
  tenantId: string;
  name: string;
}

const MODULE_NAMES: Record<ModuleKey, string> = {
  CORE: "Core",
  DIGITAL_MENU: "Cardápio Digital",
  POS: "PDV",
  INVENTORY: "Estoque",
  FINANCE: "Financeiro",
  FISCAL_REPORTS: "Fiscal e Relatórios",
};

/**
 * Contrato público do Core para os outros módulos (Cardápio Digital, PDV, ...).
 *
 * Os módulos de negócio nunca acessam entidades/repositórios do Core diretamente —
 * só este gateway, que devolve DTOs simples. Mantém o isolamento entre bounded
 * contexts descrito em docs/architecture.md.
 */
@injectable()
export class CoreGateway {
  constructor(
    @inject("enabledModuleRepository")
    private readonly enabledModuleRepository: IEnabledModuleRepository,
    @inject("establishmentRepository")
    private readonly establishmentRepository: IEstablishmentRepository,
    @inject("workstationRepository")
    private readonly workstationRepository: IWorkstationRepository,
    @inject("accountRepository")
    private readonly accountRepository: IAccountRepository,
  ) {}

  /**
   * Autorização de supervisor (como a "senha de gerente" dos PDVs): devolve o
   * admin do negócio dono deste PIN, ou null. Usado para liberar ações sensíveis
   * no terminal, como cancelar uma venda.
   */
  async verifyAdminPin(tenantId: string, pin: string): Promise<{ accountId: string; name: string } | null> {
    let pinHash: string;
    try {
      pinHash = PinHasher.hash(tenantId, pin);
    } catch {
      return null;
    }
    const account = await this.accountRepository.getByPinHash(tenantId, pinHash);
    if (!account || account.role.value !== AccountRole.OWNER) return null;
    return { accountId: account.id, name: account.name };
  }

  async isModuleEnabled(tenantId: string, module: ModuleKey): Promise<boolean> {
    if (module === ModuleKey.CORE) return true;
    const enabledModule = await this.enabledModuleRepository.getByTenantAndModule(tenantId, module);
    // Ativo = liberado pela Simplify E ligado pelo dono.
    return enabledModule?.active ?? false;
  }

  async assertModuleEnabled(tenantId: string, module: ModuleKey): Promise<void> {
    if (!(await this.isModuleEnabled(tenantId, module))) {
      throw new ForbiddenError(`O módulo ${MODULE_NAMES[module]} não está habilitado para este estabelecimento.`);
    }
  }

  /**
   * Além do módulo estar ativo no tenant, operadores só usam módulos pelo
   * terminal: a estação precisa continuar pareada, permitir este operador e
   * carregar o módulo. O dono acessa todos os módulos ativos pelo painel.
   */
  async assertModuleAccess(request: IModuleAccessRequest, module: ModuleKey): Promise<void> {
    await this.assertModuleEnabled(request.tenantId, module);
    if (request.role !== AccountRole.OPERATOR) return;

    const workstation = await this.getOperatorWorkstation(request);
    if (!workstation?.hasModule(module)) {
      throw new ForbiddenError(`Esta estação de trabalho não tem acesso ao módulo ${MODULE_NAMES[module]}.`);
    }
  }

  /** Estação válida para a sessão de terminal deste operador (ou null). */
  async getOperatorWorkstation({ accountId, tenantId, workstationId }: IModuleAccessRequest) {
    const workstation = workstationId ? await this.workstationRepository.getById(workstationId) : null;
    if (!workstation || workstation.tenantId !== tenantId || !workstation.isPaired) return null;
    return workstation.allowsOperator(accountId) ? workstation : null;
  }

  /** Nomes das estações do tenant (para exibir "Caixa 1", "Caixa 2"... em outros módulos). */
  async listWorkstationNames(tenantId: string): Promise<Record<string, string>> {
    const workstations = await this.workstationRepository.listByTenantId(tenantId);
    return Object.fromEntries(workstations.map((w) => [w.id, w.name]));
  }

  /** Por enquanto cada tenant tem um único estabelecimento (criado no signup). */
  async getPrimaryEstablishment(tenantId: string): Promise<IEstablishmentSummary | null> {
    const [establishment] = await this.establishmentRepository.listByTenantId(tenantId);
    return establishment ? { id: establishment.id, tenantId: establishment.tenantId, name: establishment.name } : null;
  }

  async getEstablishment(establishmentId: string): Promise<IEstablishmentSummary | null> {
    const establishment = await this.establishmentRepository.getById(establishmentId);
    return establishment ? { id: establishment.id, tenantId: establishment.tenantId, name: establishment.name } : null;
  }
}
