import { ForbiddenError } from "@/core/errors/forbidden-error";
import { ModuleKey } from "@prisma/client";
import { Tenant } from "../../entities/tenant";
import { AccountRole, Role } from "../../entities/value-objects/role";
import { ITenantRepository } from "../../repositories/tenant-repository";
import { makeAccount } from "../../tests/factories/make-account";
import { InMemoryAccountRepository } from "../../tests/in-memory-account-repository";
import { InMemoryEnabledModuleRepository } from "../../tests/in-memory-enabled-module-repository";
import { CreateAccountUseCase } from "../../use-cases/account/create-account.use-case";
import { ListEnabledModulesUseCase } from "../../use-cases/module/list-enabled-modules.use-case";
import { SetModuleAllowedUseCase } from "../../use-cases/module/set-module-allowed.use-case";
import { ToggleModuleUseCase } from "../../use-cases/module/toggle-module.use-case";
import { ToggleModuleService } from "../module/toggle-module-service";
import { ConsultantService } from "./consultant-service";
import { TenantAdminService } from "./tenant-admin-service";

const as = (role: AccountRole, tenantId: string | null = null) =>
  makeAccount({ role: Role.loadRole(role), tenantId } as never);

describe("Simplify staff and module grants", () => {
  let modules: InMemoryEnabledModuleRepository;
  let tenantAdmin: TenantAdminService;
  let toggle: ToggleModuleService;

  beforeEach(() => {
    modules = new InMemoryEnabledModuleRepository();
    const tenants = {
      getById: async (id: string) => (id === "tenant-1" ? ({ id } as Tenant) : null),
      listSummaries: async () => [],
    } as unknown as ITenantRepository;
    tenantAdmin = new TenantAdminService(tenants, new SetModuleAllowedUseCase(modules), new ListEnabledModulesUseCase(modules));
    toggle = new ToggleModuleService(new ToggleModuleUseCase(modules));
  });

  it("the consultant allows a module and the owner turns it on/off", async () => {
    const consultant = as(AccountRole.CONSULTANT);
    const owner = as(AccountRole.OWNER, "tenant-1");

    // Antes de liberar, o dono não consegue ligar.
    await expect(toggle.execute("tenant-1", ModuleKey.INVENTORY, true, owner)).rejects.toThrow(ForbiddenError);

    const { modules: afterGrant } = await tenantAdmin.setModuleAllowed(consultant, "tenant-1", ModuleKey.INVENTORY, true);
    expect(afterGrant.find((m) => m.module === ModuleKey.INVENTORY)).toMatchObject({ allowed: true, enabled: true, active: true });

    const { enabledModule } = await toggle.execute("tenant-1", ModuleKey.INVENTORY, false, owner);
    expect(enabledModule.active).toBe(false);

    // Consultor retira a liberação: fica inativo mesmo que o dono ligue de novo depois.
    await tenantAdmin.setModuleAllowed(consultant, "tenant-1", ModuleKey.INVENTORY, false);
    await expect(toggle.execute("tenant-1", ModuleKey.INVENTORY, true, owner)).rejects.toThrow(ForbiddenError);
  });

  it("only Simplify staff grants modules; operators cannot toggle them", async () => {
    await expect(
      tenantAdmin.setModuleAllowed(as(AccountRole.OWNER, "tenant-1"), "tenant-1", ModuleKey.POS, true),
    ).rejects.toThrow(ForbiddenError);

    await tenantAdmin.setModuleAllowed(as(AccountRole.SUPER_ADMIN), "tenant-1", ModuleKey.POS, true);
    await expect(
      toggle.execute("tenant-1", ModuleKey.POS, false, as(AccountRole.OPERATOR, "tenant-1")),
    ).rejects.toThrow(ForbiddenError);
  });

  it("only the super admin creates consultants, who are forced to change password", async () => {
    const accounts = new InMemoryAccountRepository();
    const service = new ConsultantService(new CreateAccountUseCase(accounts), accounts);
    const data = { name: "Carlos Consultor", email: "carlos@simplify.test", password: "Provisoria1" };

    await expect(service.create(as(AccountRole.CONSULTANT), data)).rejects.toThrow(ForbiddenError);

    const { account } = await service.create(as(AccountRole.SUPER_ADMIN), data);
    expect(account.role.value).toBe(AccountRole.CONSULTANT);
    expect(account.tenantId).toBeNull();
    expect(account.mustChangePassword).toBe(true);
    expect((await service.list(as(AccountRole.SUPER_ADMIN))).accounts).toHaveLength(1);
  });
});
