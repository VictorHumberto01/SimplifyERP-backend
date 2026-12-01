import { FastifyReply, FastifyRequest } from "fastify";
import { container, injectable } from "tsyringe";
import { toRequester } from "@/modules/core/contracts/requester";
import {
  IAddTabItemDto,
  ICancelTabDto,
  IOpenTabDto,
  IRefundPaymentDto,
  IRegisterPaymentDto,
  ISetDiscountDto,
} from "@/modules/pos/dtos/pos.dto";
import { PosService } from "@/modules/pos/services/pos-service";
import { TabPresenter } from "@/modules/pos/http/presenters/tab-presenter";

type TabParams = { Params: { tabId: string } };
type ItemParams = { Params: { tabId: string; itemId: string } };
type PaymentParams = { Params: { tabId: string; paymentId: string } };

const service = () => container.resolve(PosService);
const tabReply = (reply: FastifyReply, tab: Parameters<typeof TabPresenter.toHttp>[0], status = 200) =>
  reply.status(status).send({ tab: TabPresenter.toHttp(tab) });

const HEARTBEAT_MS = 25_000;

@injectable()
export class PosController {
  async listOpen(req: FastifyRequest, reply: FastifyReply) {
    const requester = toRequester(req.account, req.workstationId);
    const [{ tabs }, workstations] = await Promise.all([service().listOpen(requester), service().workstationNames(requester)]);
    return reply.status(200).send({ tabs: tabs.map(TabPresenter.toHttp), workstations });
  }

  async get(req: FastifyRequest<TabParams>, reply: FastifyReply) {
    const { tab } = await service().get(toRequester(req.account, req.workstationId), req.params.tabId);
    return tabReply(reply, tab);
  }

  async catalog(req: FastifyRequest, reply: FastifyReply) {
    return reply.status(200).send(await service().catalog(toRequester(req.account, req.workstationId)));
  }

  async open(req: FastifyRequest<{ Body: IOpenTabDto }>, reply: FastifyReply) {
    const { tab } = await service().open(toRequester(req.account, req.workstationId), req.body ?? {});
    return tabReply(reply, tab, 201);
  }

  async addItem(req: FastifyRequest<TabParams & { Body: IAddTabItemDto }>, reply: FastifyReply) {
    const { tab } = await service().addItem(toRequester(req.account, req.workstationId), req.params.tabId, req.body);
    return tabReply(reply, tab, 201);
  }

  async updateItem(req: FastifyRequest<ItemParams & { Body: { quantity: number } }>, reply: FastifyReply) {
    const { tab } = await service().changeItemQuantity(
      toRequester(req.account, req.workstationId),
      req.params.tabId,
      req.params.itemId,
      req.body.quantity,
    );
    return tabReply(reply, tab);
  }

  async removeItem(req: FastifyRequest<ItemParams>, reply: FastifyReply) {
    const { tab } = await service().removeItem(toRequester(req.account, req.workstationId), req.params.tabId, req.params.itemId);
    return tabReply(reply, tab);
  }

  async setDiscount(req: FastifyRequest<TabParams & { Body: ISetDiscountDto }>, reply: FastifyReply) {
    const { tab } = await service().setDiscount(toRequester(req.account, req.workstationId), req.params.tabId, req.body);
    return tabReply(reply, tab);
  }

  async registerPayment(req: FastifyRequest<TabParams & { Body: IRegisterPaymentDto }>, reply: FastifyReply) {
    const { tab, payment } = await service().registerPayment(toRequester(req.account, req.workstationId), req.params.tabId, req.body);
    return reply.status(201).send({ tab: TabPresenter.toHttp(tab), changeCents: payment.change.cents });
  }

  async refundPayment(req: FastifyRequest<PaymentParams & { Body: IRefundPaymentDto }>, reply: FastifyReply) {
    const { tab } = await service().refundPayment(
      toRequester(req.account, req.workstationId),
      req.params.tabId,
      req.params.paymentId,
      req.body ?? {},
    );
    return tabReply(reply, tab);
  }

  async close(req: FastifyRequest<TabParams>, reply: FastifyReply) {
    const { tab } = await service().close(toRequester(req.account, req.workstationId), req.params.tabId);
    return tabReply(reply, tab);
  }

  async cancel(req: FastifyRequest<TabParams & { Body: ICancelTabDto }>, reply: FastifyReply) {
    const { tab } = await service().cancel(toRequester(req.account, req.workstationId), req.params.tabId, req.body);
    return tabReply(reply, tab);
  }

  async summary(req: FastifyRequest, reply: FastifyReply) {
    const requester = toRequester(req.account, req.workstationId);
    const [{ closedTabs, byWorkstation, ...summary }, workstations] = await Promise.all([
      service().summary(requester),
      service().workstationNames(requester),
    ]);
    return reply.status(200).send({
      summary: {
        ...summary,
        workstationId: requester.workstationId,
        byWorkstation: byWorkstation.map((entry) => ({
          ...entry,
          name: entry.workstationId ? (workstations[entry.workstationId] ?? "Caixa removido") : "Painel",
        })),
        closedTabs: closedTabs.map(TabPresenter.toHttp),
      },
      workstations,
    });
  }

  /** SSE: avisa as telas do caixa quando uma comanda muda (inclusive pedido vindo da mesa). */
  async stream(req: FastifyRequest, reply: FastifyReply) {
    const raw = reply.raw;
    const send = (chunk: string) => {
      if (!raw.writableEnded) raw.write(chunk);
    };
    const unsubscribe = await service().subscribe(toRequester(req.account, req.workstationId), (payload) =>
      send(`event: pos\ndata: ${JSON.stringify(payload)}\n\n`),
    );

    reply.hijack();
    raw.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    send("retry: 3000\n\n");
    send("event: ready\ndata: {}\n\n");
    const heartbeat = setInterval(() => send(": ping\n\n"), HEARTBEAT_MS);
    req.raw.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe().catch(() => undefined);
    });
  }
}
