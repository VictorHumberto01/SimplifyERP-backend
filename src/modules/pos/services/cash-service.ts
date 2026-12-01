import { BadRequestError } from "@/core/errors/bad-request.error";
import { ForbiddenError } from "@/core/errors/forbidden-error";
import { isValidBusinessDate, toBusinessDate } from "@/core/utils/business-date";
import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { IRequester } from "@/modules/core/contracts/requester";
import { inject, injectable } from "tsyringe";
import { ICashMovementDto, ICloseCashDto, IOpenCashDto } from "../dtos/pos.dto";
import { CashMovementType } from "../entities/cash-session";
import { BillingUseCase } from "../use-cases/billing.use-case";
import { CashRegisterUseCase } from "../use-cases/cash-register.use-case";
import { authorizeSensitive } from "./authorize-sensitive";
import { PosService } from "./pos-service";

/**
 * Caixa (turnos por terminal) e faturamento do dia. Operação de caixa vale no
 * terminal e no painel; relatórios, fechamento do dia e fechar o caixa de outro
 * terminal são do dono.
 */
@injectable()
export class CashService {
  constructor(
    @inject(PosService) private readonly pos: PosService,
    @inject(CoreGateway) private readonly coreGateway: CoreGateway,
    @inject(CashRegisterUseCase) private readonly cash: CashRegisterUseCase,
    @inject(BillingUseCase) private readonly billing: BillingUseCase,
  ) {}

  private assertManager(requester: IRequester) {
    if (!requester.canManageEstablishment) throw new ForbiddenError("Apenas o administrador do estabelecimento pode fazer isso.");
  }

  private date(value?: string | null) {
    if (value == null || value === "") return undefined;
    if (!isValidBusinessDate(value)) throw new BadRequestError("Data inválida (use AAAA-MM-DD).");
    return value;
  }

  async current(requester: IRequester) {
    return this.cash.current(await this.pos.resolve(requester));
  }

  async open(requester: IRequester, data: IOpenCashDto) {
    return this.cash.open(await this.pos.resolve(requester), { openingFloatCents: data.openingFloatCents, openedById: requester.accountId });
  }

  async supply(requester: IRequester, data: ICashMovementDto) {
    return this.cash.addMovement(await this.pos.resolve(requester), {
      type: CashMovementType.SUPPLY,
      amountCents: data.amountCents,
      reason: data.reason,
      createdById: requester.accountId,
    });
  }

  /** Sangria tira dinheiro da gaveta: no terminal, só com o PIN do administrador. */
  async withdraw(requester: IRequester, data: ICashMovementDto) {
    const authorizedById = await authorizeSensitive(this.coreGateway, requester, data.adminPin, "A sangria");
    return this.cash.addMovement(await this.pos.resolve(requester), {
      type: CashMovementType.WITHDRAWAL,
      amountCents: data.amountCents,
      reason: data.reason,
      createdById: requester.accountId,
      authorizedById,
    });
  }

  async close(requester: IRequester, data: ICloseCashDto) {
    return this.cash.close(await this.pos.resolve(requester), { ...data, closedById: requester.accountId });
  }

  async closeById(requester: IRequester, sessionId: string, data: ICloseCashDto) {
    this.assertManager(requester);
    return this.cash.closeById(await this.pos.resolve(requester), sessionId, { ...data, closedById: requester.accountId });
  }

  async sessions(requester: IRequester, date?: string | null) {
    this.assertManager(requester);
    return this.cash.listByDate(await this.pos.resolve(requester), this.date(date) ?? toBusinessDate());
  }

  async report(requester: IRequester, date?: string | null) {
    this.assertManager(requester);
    return this.billing.report(await this.pos.resolve(requester), this.date(date));
  }

  async closeDay(requester: IRequester, date: string, snapshot: Parameters<BillingUseCase["closeDay"]>[3]) {
    this.assertManager(requester);
    const businessDate = this.date(date);
    if (!businessDate) throw new BadRequestError("Informe a data a fechar.");
    return this.billing.closeDay(await this.pos.resolve(requester), businessDate, requester.accountId, snapshot);
  }

  async closings(requester: IRequester) {
    this.assertManager(requester);
    return this.billing.listClosings(await this.pos.resolve(requester));
  }

  async workstationNames(requester: IRequester) {
    return this.pos.workstationNames(requester);
  }
}
