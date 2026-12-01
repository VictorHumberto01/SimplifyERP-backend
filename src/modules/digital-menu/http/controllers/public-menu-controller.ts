import { FastifyReply, FastifyRequest } from "fastify";
import { container, injectable } from "tsyringe";
import { IPlaceOrderDto } from "@/modules/digital-menu/dtos/digital-menu.dto";
import { PublicMenuService } from "@/modules/digital-menu/services/public-menu-service";
import { MenuPresenter } from "@/modules/digital-menu/http/presenters/menu-presenter";
import { OrderPresenter } from "@/modules/digital-menu/http/presenters/order-presenter";

type TokenParams = { Params: { token: string } };

@injectable()
export class PublicMenuController {
  public async getMenu(req: FastifyRequest<TokenParams>, reply: FastifyReply) {
    const { table, menu, establishmentName } = await container.resolve(PublicMenuService).getMenu(req.params.token);
    return reply.status(200).send({
      establishment: { name: establishmentName },
      table: { label: table.label },
      menu: MenuPresenter.toPublic(menu),
    });
  }

  public async placeOrder(req: FastifyRequest<TokenParams & { Body: IPlaceOrderDto }>, reply: FastifyReply) {
    const { order } = await container.resolve(PublicMenuService).placeOrder(req.params.token, req.body);
    return reply.status(201).send({ order: OrderPresenter.toPublic(order) });
  }

  public async getOrder(req: FastifyRequest<{ Params: { token: string; orderId: string } }>, reply: FastifyReply) {
    const { order } = await container.resolve(PublicMenuService).getOrder(req.params.token, req.params.orderId);
    return reply.status(200).send({ order: OrderPresenter.toPublic(order) });
  }
}
