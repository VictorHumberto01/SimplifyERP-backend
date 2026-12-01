import { inject, injectable } from "tsyringe";
import { CoreGateway } from "../../contracts/core-gateway";
import { Account } from "../../entities/account";
import { AccountRole } from "../../entities/value-objects/role";
import { ListEnabledModulesUseCase } from "../../use-cases/module/list-enabled-modules.use-case";

@injectable()
export class ListModulesService {
  constructor(
    @inject(ListEnabledModulesUseCase)
    private readonly listEnabledModulesUseCase: ListEnabledModulesUseCase,
    @inject(CoreGateway)
    private readonly coreGateway: CoreGateway,
  ) {}

  /**
   * Além do estado do tenant, devolve `accessible`: o que *esta sessão* pode usar.
   * Operadores só usam módulos pelo terminal, limitados aos da estação.
   */
  async execute(tenantId: string, requester: Account, workstationId: string | null = null) {
    const { modules } = await this.listEnabledModulesUseCase.execute({ tenantId });

    let workstationModules: Set<string> | null = null;
    if (requester.role.value === AccountRole.OPERATOR) {
      const workstation = await this.coreGateway.getOperatorWorkstation({
        accountId: requester.id,
        tenantId,
        role: requester.role.value,
        workstationId,
      });
      workstationModules = new Set(workstation?.modules ?? []);
    }

    return {
      modules: modules.map((status) => ({
        ...status,
        accessible: status.active && (workstationModules ? workstationModules.has(status.module) : true),
      })),
    };
  }
}
