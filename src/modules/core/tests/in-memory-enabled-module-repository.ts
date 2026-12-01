import { ModuleKey } from "@prisma/client";
import { EnabledModule } from "@/modules/core/entities/enabled-module";
import { IEnabledModuleRepository } from "@/modules/core/repositories/enabled-module-repository";

export class InMemoryEnabledModuleRepository implements IEnabledModuleRepository {
  items: EnabledModule[] = [];

  async save(enabledModule: EnabledModule): Promise<EnabledModule> {
    const index = this.items.findIndex((item) => item.id === enabledModule.id);
    if (index === -1) this.items.push(enabledModule);
    else this.items[index] = enabledModule;
    return enabledModule;
  }

  async listByTenantId(tenantId: string): Promise<EnabledModule[]> {
    return this.items.filter((item) => item.tenantId === tenantId);
  }

  async getByTenantAndModule(tenantId: string, module: ModuleKey): Promise<EnabledModule | null> {
    return this.items.find((item) => item.tenantId === tenantId && item.module === module) ?? null;
  }
}
