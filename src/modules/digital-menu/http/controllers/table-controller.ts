import { FastifyReply, FastifyRequest } from "fastify";
import { container, injectable } from "tsyringe";
import { toRequester } from "@/modules/core/contracts/requester";
import { ITableDto } from "@/modules/digital-menu/dtos/digital-menu.dto";
import { TableService } from "@/modules/digital-menu/services/table-service";
import { TablePresenter } from "@/modules/digital-menu/http/presenters/table-presenter";

type TableParams = { Params: { tableId: string } };

@injectable()
export class TableController {
  public async list(req: FastifyRequest, reply: FastifyReply) {
    const { tables } = await container.resolve(TableService).list(toRequester(req.account));
    return reply.status(200).send({ tables: tables.map(TablePresenter.toHttp) });
  }

  public async create(req: FastifyRequest<{ Body: ITableDto }>, reply: FastifyReply) {
    const { table } = await container.resolve(TableService).create(toRequester(req.account), req.body);
    return reply.status(201).send({ table: TablePresenter.toHttp(table) });
  }

  public async rename(req: FastifyRequest<TableParams & { Body: ITableDto }>, reply: FastifyReply) {
    const { table } = await container
      .resolve(TableService)
      .rename(toRequester(req.account), req.params.tableId, req.body);
    return reply.status(200).send({ table: TablePresenter.toHttp(table) });
  }

  public async delete(req: FastifyRequest<TableParams>, reply: FastifyReply) {
    await container.resolve(TableService).delete(toRequester(req.account), req.params.tableId);
    return reply.status(204).send();
  }

  public async regenerateQrCode(req: FastifyRequest<TableParams>, reply: FastifyReply) {
    const { table } = await container.resolve(TableService).regenerate(toRequester(req.account), req.params.tableId);
    return reply.status(200).send({ table: TablePresenter.toHttp(table) });
  }
}
