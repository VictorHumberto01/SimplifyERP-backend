import { FastifyReply, FastifyRequest } from "fastify";
import { container, injectable } from "tsyringe";
import { toRequester } from "@/modules/core/contracts/requester";
import { IKitchenSettingsDto } from "@/modules/digital-menu/dtos/digital-menu.dto";
import { OrderStatus } from "@/modules/digital-menu/entities/value-objects/order-status";
import { KitchenService } from "@/modules/digital-menu/services/kitchen-service";
import { KitchenSettingsPresenter } from "@/modules/digital-menu/http/presenters/kitchen-settings-presenter";
import { OrderPresenter } from "@/modules/digital-menu/http/presenters/order-presenter";

const HEARTBEAT_MS = 25_000;

@injectable()
export class KitchenController {
  public async board(req: FastifyRequest, reply: FastifyReply) {
    const { orders, settings } = await container.resolve(KitchenService).board(toRequester(req.account));
    return reply.status(200).send({
      orders: orders.map(OrderPresenter.toKitchen),
      settings: KitchenSettingsPresenter.toHttp(settings),
      serverTime: new Date().toISOString(),
    });
  }

  public async changeStatus(
    req: FastifyRequest<{ Params: { orderId: string }; Body: { status: OrderStatus } }>,
    reply: FastifyReply,
  ) {
    const { order } = await container
      .resolve(KitchenService)
      .changeStatus(toRequester(req.account), req.params.orderId, req.body.status);
    return reply.status(200).send({ order: OrderPresenter.toKitchen(order) });
  }

  public async getSettings(req: FastifyRequest, reply: FastifyReply) {
    const { settings } = await container.resolve(KitchenService).getSettings(toRequester(req.account));
    return reply.status(200).send({ settings: KitchenSettingsPresenter.toHttp(settings) });
  }

  public async updateSettings(req: FastifyRequest<{ Body: IKitchenSettingsDto }>, reply: FastifyReply) {
    const { settings } = await container.resolve(KitchenService).updateSettings(toRequester(req.account), req.body);
    return reply.status(200).send({ settings: KitchenSettingsPresenter.toHttp(settings) });
  }

  /**
   * Server-Sent Events: avisa o kanban quando chega pedido novo ou muda status.
   * O payload é só um aviso — o front recarrega o board pelo GET.
   */
  public async stream(req: FastifyRequest, reply: FastifyReply) {
    const raw = reply.raw;
    const send = (chunk: string) => {
      if (!raw.writableEnded) raw.write(chunk);
    };

    const unsubscribe = await container
      .resolve(KitchenService)
      .subscribe(toRequester(req.account), (payload) => send(`event: kitchen\ndata: ${JSON.stringify(payload)}\n\n`));

    reply.hijack();
    raw.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    send("retry: 3000\n\n");
    send(`event: ready\ndata: {}\n\n`);

    const heartbeat = setInterval(() => send(": ping\n\n"), HEARTBEAT_MS);

    req.raw.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe().catch(() => undefined);
    });
  }
}
