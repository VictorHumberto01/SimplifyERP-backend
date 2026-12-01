import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { ModuleKey } from "@prisma/client";
import { inject, injectable } from "tsyringe";
import { Account } from "../../entities/account";
import { ITenantRepository } from "../../repositories/tenant-repository";
import { ListEnabledModulesUseCase } from "../../use-cases/module/list-enabled-modules.use-case";
import { SetModuleAllowedUseCase } from "../../use-cases/module/set-module-allowed.use-case";
import { requireStaff } from "./staff-guards";

/** Consultor/super admin atendendo os clientes: lista restaurantes e libera módulos. */
@injectable()
export class TenantAdminService {
  constructor(
    @inject("tenantRepository") private readonly tenantRepository: ITenantRepository,
    @inject(SetModuleAllowedUseCase) private readonly setModuleAllowedUseCase: SetModuleAllowedUseCase,
    @inject(ListEnabledModulesUseCase) private readonly listEnabledModules: ListEnabledModulesUseCase,
  ) {}

  async list(requester: Account, search?: string) {
    requireStaff(requester);
    return { tenants: await this.tenantRepository.listSummaries(search) };
  }

  async setModuleAllowed(requester: Account, tenantId: string, module: ModuleKey, allowed: boolean) {
    requireStaff(requester);
    if (!(await this.tenantRepository.getById(tenantId))) {
      throw new ResourceNotFoundError("Cliente não encontrado.");
    }
    await this.setModuleAllowedUseCase.execute({ tenantId, module, allowed });
    return this.listEnabledModules.execute({ tenantId });
  }
}
