import { ForbiddenError } from "@/core/errors/forbidden-error";
import { ModuleKey } from "@prisma/client";
import { inject, injectable } from "tsyringe";
import { Account } from "../../entities/account";
import { AccountRole } from "../../entities/value-objects/role";
import { ToggleModuleUseCase } from "../../use-cases/module/toggle-module.use-case";

@injectable()
export class ToggleModuleService {
  constructor(
    @inject(ToggleModuleUseCase)
    private readonly toggleModuleUseCase: ToggleModuleUseCase,
  ) {}

  async execute(tenantId: string, module: ModuleKey, enabled: boolean, requester: Account) {
    // Operadores usam os módulos, mas só o dono decide quais ficam ligados.
    if (!requester.role.hasPermission(AccountRole.OWNER)) {
      throw new ForbiddenError("Só o dono do estabelecimento pode ligar ou desligar módulos.");
    }

    return this.toggleModuleUseCase.execute({ tenantId, module, enabled });
  }
}
