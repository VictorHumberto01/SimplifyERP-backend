import { BadRequestError } from "@/core/errors/bad-request.error";
import { DuplicateResourceError } from "@/core/errors/duplicate-resource-error";
import { ForbiddenError } from "@/core/errors/forbidden-error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { UnauthorizedError } from "@/core/errors/unauthorized-error";
import { ModuleKey } from "@prisma/client";
import { CoreGateway } from "../../contracts/core-gateway";
import { JwtEncrypter } from "../../cryptography/jwt-encrypter";
import { EnabledModule } from "../../entities/enabled-module";
import { Establishment } from "../../entities/establishment";
import { Password } from "../../entities/value-objects/password";
import { AccountRole, Role } from "../../entities/value-objects/role";
import { makeAccount } from "../../tests/factories/make-account";
import { InMemoryAccountRepository } from "../../tests/in-memory-account-repository";
import { InMemoryEnabledModuleRepository } from "../../tests/in-memory-enabled-module-repository";
import { InMemoryEstablishmentRepository } from "../../tests/in-memory-establishment-repository";
import { InMemorySessionRepository } from "../../tests/in-memory-session-repository";
import { InMemoryWorkstationRepository } from "../../tests/in-memory-workstation-repository";
import { CreateAccountUseCase } from "../../use-cases/account/create-account.use-case";
import { GetAccountByEmailUseCase } from "../../use-cases/account/get-account-by-email.use-case";
import { ListEnabledModulesUseCase } from "../../use-cases/module/list-enabled-modules.use-case";
import { CreateSessionUseCase } from "../../use-cases/session/create-session.use-case";
import { RevokeAllSessionsUseCase } from "../../use-cases/session/revoke-all-sessions.use-case";
import { GenerateTokenUseCase } from "../../use-cases/token/generate-token.use-case";
import { VerifyTokenUseCase } from "../../use-cases/token/verify-token.use-case";
import { CredentialsLoginService } from "../auth/credentials-login-service";
import { TerminalService } from "../terminal/terminal-service";
import { WorkstationService } from "../workstation/workstation-service";
import { ListTeamService } from "./list-team-service";
import { OperatorService } from "./operator-service";
import { AdminPinService } from "./admin-pin-service";

describe("Workstations, operators and terminal", () => {
  let accounts: InMemoryAccountRepository;
  let workstations: InMemoryWorkstationRepository;
  let sessions: InMemorySessionRepository;
  let workstationService: WorkstationService;
  let operatorService: OperatorService;
  let terminal: TerminalService;
  let listTeam: ListTeamService;
  const encrypter = new JwtEncrypter();

  const owner = (tenantId = "tenant-1") => makeAccount({ role: Role.loadRole(AccountRole.OWNER), tenantId } as never);

  beforeEach(async () => {
    accounts = new InMemoryAccountRepository();
    workstations = new InMemoryWorkstationRepository();
    sessions = new InMemorySessionRepository();
    const modules = new InMemoryEnabledModuleRepository();
    const establishments = new InMemoryEstablishmentRepository();
    await establishments.save(Establishment.create({ tenantId: "tenant-1", name: "Bistrô" }));
    for (const module of [ModuleKey.DIGITAL_MENU, ModuleKey.POS]) {
      await modules.save(EnabledModule.create({ tenantId: "tenant-1", module, allowed: true, enabled: true }));
    }

    workstationService = new WorkstationService(workstations, modules, accounts);
    operatorService = new OperatorService(
      accounts,
      workstations,
      new CreateAccountUseCase(accounts),
      new RevokeAllSessionsUseCase(sessions),
    );
    terminal = new TerminalService(
      workstations,
      accounts,
      new CoreGateway(modules, establishments, workstations, accounts),
      new ListEnabledModulesUseCase(modules),
      new GenerateTokenUseCase(encrypter),
      new CreateSessionUseCase(sessions),
    );
    listTeam = new ListTeamService(accounts);
  });

  async function pairedStation(name = "Caixa 1", modules: ModuleKey[] = [ModuleKey.POS]) {
    const { workstation } = await workstationService.create(owner(), { name, modules });
    const { code } = await workstationService.generatePairingCode(owner(), workstation.id);
    const { deviceToken } = await terminal.pair(code.toLowerCase()); // aceita minúsculas
    return { workstation, deviceToken };
  }

  describe("workstations", () => {
    it("the owner creates stations with allowed modules only, unique names", async () => {
      const { workstation } = await workstationService.create(owner(), { name: "Cozinha", modules: [ModuleKey.DIGITAL_MENU] });
      expect(workstation.modules).toEqual([ModuleKey.DIGITAL_MENU]);

      await expect(workstationService.create(owner(), { name: "Estoque", modules: [ModuleKey.INVENTORY] })).rejects.toThrow(
        BadRequestError,
      );
      await expect(workstationService.create(owner(), { name: "cozinha", modules: [ModuleKey.POS] })).rejects.toThrow(
        DuplicateResourceError,
      );
    });

    it("operators and Simplify staff cannot manage stations", async () => {
      const operator = makeAccount({ role: Role.loadRole(AccountRole.OPERATOR), tenantId: "tenant-1" } as never);
      const consultant = makeAccount({ role: Role.loadRole(AccountRole.CONSULTANT) } as never);
      const data = { name: "Caixa", modules: [ModuleKey.POS] };
      await expect(workstationService.create(operator, data)).rejects.toThrow(ForbiddenError);
      await expect(workstationService.create(consultant, data)).rejects.toThrow(ForbiddenError);
    });
  });

  describe("pairing (device codes)", () => {
    it("a pairing code links one computer and can be used only once", async () => {
      const { workstation } = await workstationService.create(owner(), { name: "Caixa 1", modules: [ModuleKey.POS] });
      const { code } = await workstationService.generatePairingCode(owner(), workstation.id);
      expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);

      const { deviceToken, workstation: paired, establishmentName, modules } = await terminal.pair(code);
      expect(paired.isPaired).toBe(true);
      expect(establishmentName).toBe("Bistrô");
      expect(modules).toEqual([ModuleKey.POS]);

      await expect(terminal.pair(code)).rejects.toThrow(ResourceNotFoundError);
      expect((await terminal.describe(deviceToken)).workstation.id).toBe(workstation.id);
    });

    it("expired codes are rejected", async () => {
      const { workstation } = await workstationService.create(owner(), { name: "Caixa 1", modules: [ModuleKey.POS] });
      const { code } = await workstationService.generatePairingCode(owner(), workstation.id);
      workstation.startPairing(workstation.pairingCodeHash!, new Date(Date.now() - 1000));

      await expect(terminal.pair(code)).rejects.toThrow(ResourceNotFoundError);
    });

    it("pairing a new computer disconnects the old one; unpairing disconnects it too", async () => {
      const { workstation, deviceToken: oldDevice } = await pairedStation();
      const { code } = await workstationService.generatePairingCode(owner(), workstation.id);

      // Até o código novo ser usado, o computador atual segue funcionando.
      await expect(terminal.describe(oldDevice)).resolves.toBeDefined();
      const { deviceToken: newDevice } = await terminal.pair(code);

      await expect(terminal.describe(oldDevice)).rejects.toThrow(UnauthorizedError);
      await workstationService.unpair(owner(), workstation.id);
      await expect(terminal.describe(newDevice)).rejects.toThrow(UnauthorizedError);
    });
  });

  describe("operators and PIN", () => {
    it("operators get a PIN (unique per restaurant) and a list of allowed stations", async () => {
      const { workstation } = await pairedStation();
      const { account } = await operatorService.create(owner(), { name: "Ana", pin: "4321", workstationIds: [workstation.id] });

      expect(account.role.value).toBe(AccountRole.OPERATOR);
      expect(account.hasPin).toBe(true);
      expect(account.email.value).toMatch(/@terminal\.invalid$/);
      expect((await workstations.getById(workstation.id))!.allowsOperator(account.id)).toBe(true);

      await expect(
        operatorService.create(owner(), { name: "Bruno", pin: "4321", workstationIds: [] }),
      ).rejects.toThrow(DuplicateResourceError);
      await expect(operatorService.create(owner(), { name: "Bruno", pin: "12a4", workstationIds: [] })).rejects.toThrow(
        BadRequestError,
      );
    });

    it("the operator opens a session on an allowed, paired station with the PIN", async () => {
      const { workstation, deviceToken } = await pairedStation();
      const { account } = await operatorService.create(owner(), { name: "Ana", pin: "4321", workstationIds: [workstation.id] });

      const { accessToken } = await terminal.loginWithPin(deviceToken, "4321", {});
      const claims = new VerifyTokenUseCase(encrypter).execute({ token: accessToken });
      expect(claims.userId).toBe(account.id);
      expect(claims.workstationId).toBe(workstation.id);
      expect(sessions.items).toHaveLength(1);

      await expect(terminal.loginWithPin(deviceToken, "9999", {})).rejects.toThrow(UnauthorizedError);
      await expect(terminal.loginWithPin("token-falso", "4321", {})).rejects.toThrow(UnauthorizedError);
    });

    it("a PIN does not open stations the operator is not allowed on", async () => {
      const { workstation: register } = await pairedStation("Caixa 1");
      const { deviceToken: kitchenDevice } = await pairedStation("Cozinha", [ModuleKey.DIGITAL_MENU]);
      await operatorService.create(owner(), { name: "Ana", pin: "4321", workstationIds: [register.id] });

      await expect(terminal.loginWithPin(kitchenDevice, "4321", {})).rejects.toThrow(UnauthorizedError);
    });

    it("changing stations/PIN and removing operators take effect", async () => {
      const { workstation, deviceToken } = await pairedStation();
      const { account } = await operatorService.create(owner(), { name: "Ana", pin: "4321", workstationIds: [] });
      await expect(terminal.loginWithPin(deviceToken, "4321", {})).rejects.toThrow(UnauthorizedError);

      await operatorService.update(owner(), account.id, { workstationIds: [workstation.id], pin: "5555" });
      await expect(terminal.loginWithPin(deviceToken, "4321", {})).rejects.toThrow(UnauthorizedError);
      await expect(terminal.loginWithPin(deviceToken, "5555", {})).resolves.toBeDefined();

      await expect(operatorService.remove(owner("tenant-2"), account.id)).rejects.toThrow(ResourceNotFoundError);
      await operatorService.remove(owner(), account.id);
      await expect(terminal.loginWithPin(deviceToken, "5555", {})).rejects.toThrow(UnauthorizedError);
      expect((await workstations.getById(workstation.id))!.allowsOperator(account.id)).toBe(false);
    });

    it("operators cannot use the dashboard e-mail login", async () => {
      const operator = makeAccount({
        role: Role.loadRole(AccountRole.OPERATOR),
        tenantId: "tenant-1",
        password: Password.createNewPassword("Senha12345"),
      } as never);
      await accounts.save(operator);
      const login = new CredentialsLoginService(
        new GetAccountByEmailUseCase(accounts),
        new GenerateTokenUseCase(encrypter),
        new CreateSessionUseCase(sessions),
      );

      await expect(login.login({ email: operator.email.value, password: "Senha12345" })).rejects.toThrow(UnauthorizedError);
    });

    it("team listing stays inside the tenant", async () => {
      const requester = owner();
      await accounts.save(requester);
      await operatorService.create(requester, { name: "Ana", pin: "4321", workstationIds: [] });
      await accounts.save(makeAccount({ tenantId: "tenant-2" } as never));
      expect((await listTeam.execute(requester)).accounts).toHaveLength(2);
    });
  });

  describe("admin PIN (supervisor authorization)", () => {
    it("the owner sets a PIN that never collides with operators and never opens a station session", async () => {
      const requester = owner();
      await accounts.save(requester);
      const { workstation, deviceToken } = await pairedStation();
      await operatorService.create(requester, { name: "Ana", pin: "4321", workstationIds: [workstation.id] });

      const adminPin = new AdminPinService(accounts);
      await expect(adminPin.set(requester, "4321")).rejects.toThrow(DuplicateResourceError);
      await adminPin.set(requester, "8080");
      await expect(operatorService.create(requester, { name: "Bia", pin: "8080", workstationIds: [] })).rejects.toThrow(
        DuplicateResourceError,
      );

      // PIN de admin autoriza, mas não entra em estação.
      await expect(terminal.loginWithPin(deviceToken, "8080", {})).rejects.toThrow(UnauthorizedError);

      const modules = new InMemoryEnabledModuleRepository();
      const gateway = new CoreGateway(modules, new InMemoryEstablishmentRepository(), workstations, accounts);
      expect(await gateway.verifyAdminPin("tenant-1", "8080")).toEqual({ accountId: requester.id, name: requester.name });
      expect(await gateway.verifyAdminPin("tenant-1", "4321")).toBeNull(); // PIN de operador não autoriza
      expect(await gateway.verifyAdminPin("tenant-2", "8080")).toBeNull();
      expect(await gateway.verifyAdminPin("tenant-1", "abc")).toBeNull();
    });

    it("operators cannot set an admin PIN", async () => {
      const operator = makeAccount({ role: Role.loadRole(AccountRole.OPERATOR), tenantId: "tenant-1" } as never);
      await expect(new AdminPinService(accounts).set(operator, "1234")).rejects.toThrow(ForbiddenError);
    });
  });

  describe("operator lifecycle safety", () => {
    it("removing an operator frees the PIN for someone else", async () => {
      const { account } = await operatorService.create(owner(), { name: "Ana", pin: "4321", workstationIds: [] });
      await operatorService.remove(owner(), account.id);
      expect(account.pinHash).toBeNull();
      await expect(operatorService.create(owner(), { name: "Bia", pin: "4321", workstationIds: [] })).resolves.toBeDefined();
    });

    it("an invalid station is rejected before creating the account (no orphan operator)", async () => {
      await expect(
        operatorService.create(owner(), { name: "Ana", pin: "4321", workstationIds: ["00000000-0000-0000-0000-000000000000"] }),
      ).rejects.toThrow(BadRequestError);
      expect(accounts.items.filter((a) => a.name === "Ana")).toHaveLength(0);
    });
  });
});
