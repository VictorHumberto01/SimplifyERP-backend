import { FastifyReply, FastifyRequest } from "fastify";
import { container, injectable } from "tsyringe";
import { toRequester } from "@/modules/core/contracts/requester";
import { IProductDto, IStockEntryDto } from "@/modules/inventory/dtos/inventory.dto";
import { InventoryService } from "@/modules/inventory/services/inventory-service";
import { ProductPresenter } from "@/modules/inventory/http/presenters/product-presenter";

type ProductParams = { Params: { productId: string } };
const service = () => container.resolve(InventoryService);

@injectable()
export class InventoryController {
  async list(req: FastifyRequest<{ Querystring: { search?: string; lowStock?: string } }>, reply: FastifyReply) {
    const { products } = await service().list(toRequester(req.account), {
      search: req.query.search,
      lowStock: req.query.lowStock === "true",
    });
    return reply.status(200).send({ products: products.map(ProductPresenter.toHttp) });
  }

  async get(req: FastifyRequest<ProductParams>, reply: FastifyReply) {
    const { product, movements } = await service().get(toRequester(req.account), req.params.productId);
    return reply.status(200).send({ product: ProductPresenter.toHttp(product), movements: movements.map(ProductPresenter.movement) });
  }

  async create(req: FastifyRequest<{ Body: IProductDto }>, reply: FastifyReply) {
    const { product } = await service().create(toRequester(req.account), req.body);
    return reply.status(201).send({ product: ProductPresenter.toHttp(product) });
  }

  async update(req: FastifyRequest<ProductParams & { Body: Partial<IProductDto> }>, reply: FastifyReply) {
    const { product } = await service().update(toRequester(req.account), req.params.productId, req.body);
    return reply.status(200).send({ product: ProductPresenter.toHttp(product) });
  }

  async delete(req: FastifyRequest<ProductParams>, reply: FastifyReply) {
    await service().delete(toRequester(req.account), req.params.productId);
    return reply.status(204).send();
  }

  async registerStock(req: FastifyRequest<ProductParams & { Body: IStockEntryDto }>, reply: FastifyReply) {
    const { product, movement } = await service().registerStock(toRequester(req.account), req.params.productId, req.body);
    return reply.status(201).send({ product: ProductPresenter.toHttp(product), movement: ProductPresenter.movement(movement) });
  }
}
