import { BadRequestError } from "@/core/errors/bad-request.error";
import { DomainEvents } from "@/core/events/domain-events";
import { ModuleKey } from "@prisma/client";
import { inject, injectable } from "tsyringe";
import { EnabledModule } from "../../entities/enabled-module";
import { ModuleEnabled } from "../../events/module-enabled.event";
import { IEnabledModuleRepository } from "../../repositories/enabled-module-repository";

interface ISetModuleAllowedRequest {
  tenantId: string;
  module: ModuleKey;
  allowed: boolean;
}

/**
 * Consultor libera (ou retira) um módulo para o cliente. Ao liberar pela
 * primeira vez o módulo já vem ligado; depois quem liga/desliga é o dono.
 */
@injectable()
export class SetModuleAllowedUseCase {
  constructor(
    @inject("enabledModuleRepository")
    private readonly enabledModuleRepository: IEnabledModuleRepository,
  ) {}

  async execute({ tenantId, module, allowed }: ISetModuleAllowedRequest) {
    if (module === ModuleKey.CORE) {
      throw new BadRequestError("O módulo Core é sempre liberado e não pode ser alterado.");
    }

    const existing = await this.enabledModuleRepository.getByTenantAndModule(tenantId, module);
    const enabledModule = existing ?? EnabledModule.create({ tenantId, module, allowed, enabled: true });
    const wasActive = existing?.active ?? false;

    enabledModule.setAllowed(allowed);
    await this.enabledModuleRepository.save(enabledModule);

    if (wasActive !== enabledModule.active) {
      DomainEvents.dispatchImmediate(new ModuleEnabled(tenantId, module, enabledModule.active));
    }

    return { enabledModule };
  }
}
