import { FastifyReply, FastifyRequest } from "fastify";
import { container, injectable } from "tsyringe";
import { toRequester } from "@/modules/core/contracts/requester";
import { InventoryCountStatus } from "@/modules/inventory/entities/inventory-count";
import { PurchaseEntryStatus } from "@/modules/inventory/entities/purchase-entry";
import { ISupplierChanges } from "@/modules/inventory/entities/supplier";
import { StockMovementType } from "@/modules/inventory/entities/stock-movement";
import { IPurchaseDto } from "@/modules/inventory/use-cases/procurement.use-case";
import { InventoryService } from "@/modules/inventory/services/inventory-service";
import { ProcurementPresenter as P } from "@/modules/inventory/http/presenters/procurement-presenter";
import { ProductPresenter } from "@/modules/inventory/http/presenters/product-presenter";

type IdParams = { Params: { id: string } };
const service = () => container.resolve(InventoryService);
const who = (req: FastifyRequest) => toRequester(req.account, req.workstationId);

/** Fornecedores, compras, inventário, kardex e relatórios do Estoque. */
@injectable()
export class ProcurementController {
  // fornecedores
  async listSuppliers(req: FastifyRequest, reply: FastifyReply) {
    const { suppliers } = await service().listSuppliers(who(req));
    return reply.send({ suppliers: suppliers.map(P.supplier) });
  }
  async createSupplier(req: FastifyRequest<{ Body: ISupplierChanges & { name: string } }>, reply: FastifyReply) {
    const { supplier } = await service().createSupplier(who(req), req.body);
    return reply.status(201).send({ supplier: P.supplier(supplier) });
  }
  async updateSupplier(req: FastifyRequest<IdParams & { Body: ISupplierChanges }>, reply: FastifyReply) {
    const { supplier } = await service().updateSupplier(who(req), req.params.id, req.body);
    return reply.send({ supplier: P.supplier(supplier) });
  }
  async deleteSupplier(req: FastifyRequest<IdParams>, reply: FastifyReply) {
    await service().deleteSupplier(who(req), req.params.id);
    return reply.status(204).send();
  }

  // compras
  async listPurchases(req: FastifyRequest<{ Querystring: { status?: PurchaseEntryStatus } }>, reply: FastifyReply) {
    const { purchases } = await service().listPurchases(who(req), req.query.status);
    return reply.send({ purchases: purchases.map(P.purchase) });
  }
  async getPurchase(req: FastifyRequest<IdParams>, reply: FastifyReply) {
    const { purchase } = await service().getPurchase(who(req), req.params.id);
    return reply.send({ purchase: P.purchase(purchase) });
  }
  async createPurchase(req: FastifyRequest<{ Body: IPurchaseDto }>, reply: FastifyReply) {
    const { purchase } = await service().createPurchase(who(req), req.body);
    return reply.status(201).send({ purchase: P.purchase(purchase) });
  }
  async updatePurchase(req: FastifyRequest<IdParams & { Body: IPurchaseDto }>, reply: FastifyReply) {
    const { purchase } = await service().updatePurchase(who(req), req.params.id, req.body);
    return reply.send({ purchase: P.purchase(purchase) });
  }
  async postPurchase(req: FastifyRequest<IdParams>, reply: FastifyReply) {
    const { purchase } = await service().postPurchase(who(req), req.params.id);
    return reply.send({ purchase: P.purchase(purchase) });
  }
  async cancelPurchase(req: FastifyRequest<IdParams>, reply: FastifyReply) {
    const { purchase } = await service().cancelPurchase(who(req), req.params.id);
    return reply.send({ purchase: P.purchase(purchase) });
  }

  // inventário
  async listCounts(req: FastifyRequest<{ Querystring: { status?: InventoryCountStatus } }>, reply: FastifyReply) {
    const { counts } = await service().listCounts(who(req), req.query.status);
    return reply.send({ counts: counts.map(P.count) });
  }
  async getCount(req: FastifyRequest<IdParams>, reply: FastifyReply) {
    const [{ count }, products] = await Promise.all([service().getCount(who(req), req.params.id), service().productNames(who(req))]);
    return reply.send({ count: P.count(count), products });
  }
  async startCount(req: FastifyRequest<{ Body: { category?: string | null; notes?: string | null } }>, reply: FastifyReply) {
    const { count } = await service().startCount(who(req), req.body ?? {});
    return reply.status(201).send({ count: P.count(count) });
  }
  async setCounts(
    req: FastifyRequest<IdParams & { Body: { items: { productId: string; countedQuantity: number | null }[] } }>,
    reply: FastifyReply,
  ) {
    const { count } = await service().setCounts(who(req), req.params.id, req.body.items);
    return reply.send({ count: P.count(count) });
  }
  async finishCount(req: FastifyRequest<IdParams>, reply: FastifyReply) {
    const { count } = await service().finishCount(who(req), req.params.id);
    return reply.send({ count: P.count(count) });
  }
  async cancelCount(req: FastifyRequest<IdParams>, reply: FastifyReply) {
    const { count } = await service().cancelCount(who(req), req.params.id);
    return reply.send({ count: P.count(count) });
  }

  // kardex
  async movements(
    req: FastifyRequest<{ Querystring: { productId?: string; type?: StockMovementType; from?: string; to?: string } }>,
    reply: FastifyReply,
  ) {
    const [{ movements }, products] = await Promise.all([service().movements(who(req), req.query), service().productNames(who(req))]);
    return reply.send({ movements: movements.map(ProductPresenter.movement), products });
  }

  // relatórios
  async valuation(req: FastifyRequest, reply: FastifyReply) {
    return reply.send(await service().reportValuation(who(req)));
  }
  async abc(req: FastifyRequest<{ Querystring: { days?: string } }>, reply: FastifyReply) {
    return reply.send(await service().reportAbc(who(req), Math.min(Math.max(Number(req.query.days) || 30, 1), 365)));
  }
  async reorder(req: FastifyRequest, reply: FastifyReply) {
    return reply.send(await service().reportReorder(who(req)));
  }
  async stale(req: FastifyRequest<{ Querystring: { days?: string } }>, reply: FastifyReply) {
    return reply.send(await service().reportStale(who(req), Math.min(Math.max(Number(req.query.days) || 30, 1), 365)));
  }
}
