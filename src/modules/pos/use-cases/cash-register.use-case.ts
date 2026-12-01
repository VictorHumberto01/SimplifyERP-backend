import { BadRequestError } from "@/core/errors/bad-request.error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { toBusinessDate } from "@/core/utils/business-date";
import { inject, injectable } from "tsyringe";
import { IPosContext } from "../dtos/pos.dto";
import { AmountsByMethod, CashMovementType, CashSession } from "../entities/cash-session";
import { ICashSessionRepository } from "../repositories/cash-repositories";

export interface ICashSessionView {
  session: CashSession;
  paymentsByMethod: AmountsByMethod;
  /** Esperado ao vivo (turno aberto) ou o congelado no fechamento. */
  expected: AmountsByMethod;
}

/**
 * Caixa por terminal (turno): abertura com fundo de troco, suprimento, sangria e
 * fechamento com conferência. Cada terminal tem no máximo um turno aberto; o
 * painel do dono tem o próprio caixa (workstationId null).
 */
@injectable()
export class CashRegisterUseCase {
  constructor(@inject("cashSessionRepository") private readonly sessions: ICashSessionRepository) {}

  async view(session: CashSession): Promise<ICashSessionView> {
    const paymentsByMethod = await this.sessions.paymentsByMethod(session.id);
    return { session, paymentsByMethod, expected: session.expected ?? session.computeExpected(paymentsByMethod) };
  }

  async current(context: IPosContext) {
    const session = await this.sessions.findOpen(context.establishmentId, context.workstationId);
    return session ? this.view(session) : null;
  }

  async requireOpen(context: IPosContext) {
    const session = await this.sessions.findOpen(context.establishmentId, context.workstationId);
    if (!session) throw new BadRequestError("Abra o caixa antes de receber pagamentos.");
    return session;
  }

  async open(context: IPosContext, data: { openingFloatCents: number; openedById: string }) {
    if (await this.sessions.findOpen(context.establishmentId, context.workstationId)) {
      throw new BadRequestError("O caixa deste terminal já está aberto.");
    }
    const session = CashSession.open({
      tenantId: context.tenantId,
      establishmentId: context.establishmentId,
      workstationId: context.workstationId,
      businessDate: toBusinessDate(),
      openingFloatCents: data.openingFloatCents,
      openedById: data.openedById,
    });
    await this.sessions.save(session);
    return this.view(session);
  }

  async addMovement(
    context: IPosContext,
    data: { type: CashMovementType; amountCents: number; reason?: string | null; createdById: string; authorizedById?: string | null },
  ) {
    const session = await this.sessions.findOpen(context.establishmentId, context.workstationId);
    if (!session) throw new BadRequestError("O caixa deste terminal está fechado.");
    const { expected } = await this.view(session);
    session.addMovement(data, expected.CASH ?? 0);
    await this.sessions.save(session);
    return this.view(session);
  }

  private async closeSession(session: CashSession, data: { counted: AmountsByMethod; notes?: string | null; closedById: string }) {
    if (data.counted.CASH == null) throw new BadRequestError("Informe o dinheiro contado na gaveta.");
    if (await this.sessions.hasOpenSalesWithPayments(session.id)) {
      throw new BadRequestError("Há vendas abertas com pagamento neste caixa: finalize ou estorne antes de fechar.");
    }
    const paymentsByMethod = await this.sessions.paymentsByMethod(session.id);
    const expected = session.computeExpected(paymentsByMethod);
    // Formas não informadas (cartão, Pix...) contam como conferidas pelo sistema.
    const counted: AmountsByMethod = { ...expected, ...data.counted };
    session.close({ counted, expected, closedById: data.closedById, notes: data.notes });
    await this.sessions.save(session);
    return { session, paymentsByMethod, expected };
  }

  async close(context: IPosContext, data: { counted: AmountsByMethod; notes?: string | null; closedById: string }) {
    const session = await this.sessions.findOpen(context.establishmentId, context.workstationId);
    if (!session) throw new BadRequestError("O caixa deste terminal já está fechado.");
    return this.closeSession(session, data);
  }

  /** Fechamento feito pelo dono, no painel, do caixa de qualquer terminal. */
  async closeById(context: IPosContext, sessionId: string, data: { counted: AmountsByMethod; notes?: string | null; closedById: string }) {
    const session = await this.sessions.getById(sessionId);
    if (!session || session.establishmentId !== context.establishmentId) throw new ResourceNotFoundError("Caixa não encontrado.");
    return this.closeSession(session, data);
  }

  async listByDate(context: IPosContext, businessDate: string) {
    const sessions = await this.sessions.listByBusinessDate(context.establishmentId, businessDate);
    const open = (await this.sessions.listOpen(context.establishmentId)).filter((s) => s.businessDate < businessDate);
    // Turnos de dias anteriores ainda abertos aparecem junto: precisam ser fechados.
    return Promise.all([...open, ...sessions].map((s) => this.view(s)));
  }

  async listOpen(establishmentId: string) {
    return this.sessions.listOpen(establishmentId);
  }
}
