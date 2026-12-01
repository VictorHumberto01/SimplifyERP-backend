import { FastifyReply, FastifyRequest } from "fastify";
import { container, injectable } from "tsyringe";
import { toRequester } from "@/modules/core/contracts/requester";
import { ICreateMenuItemDto, IUpdateMenuItemDto } from "@/modules/digital-menu/dtos/digital-menu.dto";
import { MenuService } from "@/modules/digital-menu/services/menu-service";
import { MenuPresenter } from "@/modules/digital-menu/http/presenters/menu-presenter";

type ItemParams = { Params: { itemId: string } };

@injectable()
export class MenuController {
  public async get(req: FastifyRequest, reply: FastifyReply) {
    const { menu } = await container.resolve(MenuService).get(toRequester(req.account));
    return reply.status(200).send({ menu: MenuPresenter.toHttp(menu) });
  }

  public async setPublished(req: FastifyRequest<{ Body: { published: boolean } }>, reply: FastifyReply) {
    const { menu } = await container.resolve(MenuService).setPublished(toRequester(req.account), req.body.published);
    return reply.status(200).send({ menu: MenuPresenter.toHttp(menu) });
  }

  public async addItem(req: FastifyRequest<{ Body: ICreateMenuItemDto }>, reply: FastifyReply) {
    const { item } = await container.resolve(MenuService).addItem(toRequester(req.account), req.body);
    return reply.status(201).send({ item: MenuPresenter.item(item) });
  }

  public async updateItem(req: FastifyRequest<ItemParams & { Body: IUpdateMenuItemDto }>, reply: FastifyReply) {
    const { item } = await container
      .resolve(MenuService)
      .updateItem(toRequester(req.account), req.params.itemId, req.body);
    return reply.status(200).send({ item: MenuPresenter.item(item) });
  }

  public async removeItem(req: FastifyRequest<ItemParams>, reply: FastifyReply) {
    await container.resolve(MenuService).removeItem(toRequester(req.account), req.params.itemId);
    return reply.status(204).send();
  }
}
