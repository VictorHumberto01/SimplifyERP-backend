import { FastifyReply, FastifyRequest } from "fastify";
import { container, injectable } from "tsyringe";
import { toRequester } from "@/modules/core/contracts/requester";
import { ICashMovementDto, ICloseCashDto, IOpenCashDto } from "@/modules/pos/dtos/pos.dto";
import { CashService } from "@/modules/pos/services/cash-service";
import { CashPresenter } from "@/modules/pos/http/presenters/cash-presenter";
import { ICashSessionView } from "@/modules/pos/use-cases/cash-register.use-case";

type DateQuery = { Querystring: { date?: string } };
const service = () => container.resolve(CashService);

@injectable()
export class CashController {
  private async sessionReply(req: FastifyRequest, reply: FastifyReply, view: ICashSessionView | null, status = 200) {
    const requester = toRequester(req.account, req.workstationId);
    const names = await service().workstationNames(requester);
    return reply
      .status(status)
      .send({ session: view ? CashPresenter.toHttp(view, names, !requester.canManageEstablishment) : null });
  }

  async current(req: FastifyRequest, reply: FastifyReply) {
    return this.sessionReply(req, reply, await service().current(toRequester(req.account, req.workstationId)));
  }

  async open(req: FastifyRequest<{ Body: IOpenCashDto }>, reply: FastifyReply) {
    return this.sessionReply(req, reply, await service().open(toRequester(req.account, req.workstationId), req.body), 201);
  }

  async supply(req: FastifyRequest<{ Body: ICashMovementDto }>, reply: FastifyReply) {
    return this.sessionReply(req, reply, await service().supply(toRequester(req.account, req.workstationId), req.body), 201);
  }

  async withdraw(req: FastifyRequest<{ Body: ICashMovementDto }>, reply: FastifyReply) {
    return this.sessionReply(req, reply, await service().withdraw(toRequester(req.account, req.workstationId), req.body), 201);
  }

  /** Depois de fechar, o resultado (esperado x contado) aparece para quem fechou. */
  async close(req: FastifyRequest<{ Body: ICloseCashDto }>, reply: FastifyReply) {
    return this.sessionReply(req, reply, await service().close(toRequester(req.account, req.workstationId), req.body));
  }

  async closeById(req: FastifyRequest<{ Params: { sessionId: string }; Body: ICloseCashDto }>, reply: FastifyReply) {
    const view = await service().closeById(toRequester(req.account, req.workstationId), req.params.sessionId, req.body);
    return this.sessionReply(req, reply, view);
  }

  async sessions(req: FastifyRequest<DateQuery>, reply: FastifyReply) {
    const requester = toRequester(req.account, req.workstationId);
    const [views, names] = await Promise.all([service().sessions(requester, req.query.date), service().workstationNames(requester)]);
    return reply.status(200).send({ sessions: views.map((v) => CashPresenter.toHttp(v, names)) });
  }

  async report(req: FastifyRequest<DateQuery>, reply: FastifyReply) {
    const requester = toRequester(req.account, req.workstationId);
    const [report, names] = await Promise.all([service().report(requester, req.query.date), service().workstationNames(requester)]);
    return reply.status(200).send({ report: CashPresenter.report(report, names) });
  }

  async closeDay(req: FastifyRequest<{ Body: { date: string } }>, reply: FastifyReply) {
    const requester = toRequester(req.account, req.workstationId);
    const names = await service().workstationNames(requester);
    const closing = await service().closeDay(requester, req.body.date, (report) => CashPresenter.report(report, names));
    return reply.status(201).send({ closing: { id: closing.id, businessDate: closing.businessDate, closedAt: closing.closedAt } });
  }

  async closings(req: FastifyRequest, reply: FastifyReply) {
    const closings = await service().closings(toRequester(req.account, req.workstationId));
    return reply.status(200).send({ closings });
  }
}
