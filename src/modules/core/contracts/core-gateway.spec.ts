import { ForbiddenError } from "@/core/errors/forbidden-error";
import { ModuleKey } from "@prisma/client";
import { EnabledModule } from "../entities/enabled-module";
import { Establishment } from "../entities/establishment";
import { Workstation } from "../entities/workstation";
import { AccountRole } from "../entities/value-objects/role";
import { InMemoryEnabledModuleRepository } from "../tests/in-memory-enabled-module-repository";
import { InMemoryEstablishmentRepository } from "../tests/in-memory-establishment-repository";
import { InMemoryWorkstationRepository } from "../tests/in-memory-workstation-repository";
import { InMemoryAccountRepository } from "../tests/in-memory-account-repository";
import { CoreGateway } from "./core-gateway";

describe("CoreGateway", () => {
  let modules: InMemoryEnabledModuleRepository;
  let establishments: InMemoryEstablishmentRepository;
  let workstations: InMemoryWorkstationRepository;
  let sut: CoreGateway;

  beforeEach(() => {
    modules = new InMemoryEnabledModuleRepository();
    establishments = new InMemoryEstablishmentRepository();
    workstations = new InMemoryWorkstationRepository();
    sut = new CoreGateway(modules, establishments, workstations, new InMemoryAccountRepository());
  });

  it("treats CORE as always enabled", async () => {
    expect(await sut.isModuleEnabled("tenant-1", ModuleKey.CORE)).toBe(true);
  });

  it("reports a module without a row as disabled and rejects access", async () => {
    expect(await sut.isModuleEnabled("tenant-1", ModuleKey.DIGITAL_MENU)).toBe(false);
    await expect(sut.assertModuleEnabled("tenant-1", ModuleKey.DIGITAL_MENU)).rejects.toThrow(ForbiddenError);
  });

  it("a module is active only when allowed by Simplify AND enabled by the owner", async () => {
    const row = EnabledModule.create({ tenantId: "tenant-1", module: ModuleKey.DIGITAL_MENU, allowed: true, enabled: true });
    await modules.save(row);
    await expect(sut.assertModuleEnabled("tenant-1", ModuleKey.DIGITAL_MENU)).resolves.toBeUndefined();

    row.setEnabled(false);
    expect(await sut.isModuleEnabled("tenant-1", ModuleKey.DIGITAL_MENU)).toBe(false);

    row.setEnabled(true);
    row.setAllowed(false);
    expect(await sut.isModuleEnabled("tenant-1", ModuleKey.DIGITAL_MENU)).toBe(false);
  });

  it("operators use modules only through a paired workstation that allows them", async () => {
    for (const module of [ModuleKey.DIGITAL_MENU, ModuleKey.POS]) {
      await modules.save(EnabledModule.create({ tenantId: "tenant-1", module, allowed: true, enabled: true }));
    }
    const kitchen = Workstation.create({
      tenantId: "tenant-1",
      name: "Cozinha",
      modules: [ModuleKey.DIGITAL_MENU],
      operatorIds: ["op-1"],
    });
    await workstations.save(kitchen);

    const operator = { accountId: "op-1", tenantId: "tenant-1", role: AccountRole.OPERATOR, workstationId: kitchen.id };

    // Estação ainda não pareada: nada liberado.
    await expect(sut.assertModuleAccess(operator, ModuleKey.DIGITAL_MENU)).rejects.toThrow(ForbiddenError);

    kitchen.completePairing("device-hash");
    await expect(sut.assertModuleAccess(operator, ModuleKey.DIGITAL_MENU)).resolves.toBeUndefined();
    await expect(sut.assertModuleAccess(operator, ModuleKey.POS)).rejects.toThrow(ForbiddenError);
    await expect(sut.assertModuleAccess({ ...operator, workstationId: null }, ModuleKey.DIGITAL_MENU)).rejects.toThrow(
      ForbiddenError,
    );
    await expect(sut.assertModuleAccess({ ...operator, accountId: "op-2" }, ModuleKey.DIGITAL_MENU)).rejects.toThrow(
      ForbiddenError,
    );

    kitchen.unpair();
    await expect(sut.assertModuleAccess(operator, ModuleKey.DIGITAL_MENU)).rejects.toThrow(ForbiddenError);

    const owner = { accountId: "owner", tenantId: "tenant-1", role: AccountRole.OWNER, workstationId: null };
    await expect(sut.assertModuleAccess(owner, ModuleKey.POS)).resolves.toBeUndefined();
  });

  it("returns the tenant's establishment as a plain summary", async () => {
    const establishment = Establishment.create({ tenantId: "tenant-1", name: "Bistrô" });
    await establishments.save(establishment);

    expect(await sut.getPrimaryEstablishment("tenant-1")).toEqual({
      id: establishment.id,
      tenantId: "tenant-1",
      name: "Bistrô",
    });
    expect(await sut.getPrimaryEstablishment("other")).toBeNull();
  });
});
