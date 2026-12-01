import { ModuleKey } from "@prisma/client";
import { inject, injectable } from "tsyringe";
import { IEnabledModuleRepository } from "../../repositories/enabled-module-repository";

// CORE is implicit and always on — never listed as a toggle.
export const TOGGLEABLE_MODULES: ModuleKey[] = [
  ModuleKey.DIGITAL_MENU,
  ModuleKey.POS,
  ModuleKey.INVENTORY,
  ModuleKey.FINANCE,
  ModuleKey.FISCAL_REPORTS,
];

interface IListEnabledModulesRequest {
  tenantId: string;
}

export interface IModuleStatus {
  module: ModuleKey;
  /** Liberado pela Simplify para este cliente. */
  allowed: boolean;
  /** Ligado pelo dono (entre os liberados). */
  enabled: boolean;
  /** Funcionando de fato: liberado e ligado. */
  active: boolean;
}

@injectable()
export class ListEnabledModulesUseCase {
  constructor(
    @inject("enabledModuleRepository")
    private readonly enabledModuleRepository: IEnabledModuleRepository,
  ) {}

  async execute({ tenantId }: IListEnabledModulesRequest): Promise<{ modules: IModuleStatus[] }> {
    const rows = await this.enabledModuleRepository.listByTenantId(tenantId);
    const byModule = new Map(rows.map((row) => [row.module, row]));

    const modules = TOGGLEABLE_MODULES.map((module) => {
      const row = byModule.get(module);
      return {
        module,
        allowed: row?.allowed ?? false,
        enabled: row?.enabled ?? false,
        active: row?.active ?? false,
      };
    });

    return { modules };
  }
}
