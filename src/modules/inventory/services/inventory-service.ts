import { BadRequestError } from "@/core/errors/bad-request.error";
import { ForbiddenError } from "@/core/errors/forbidden-error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { IRequester } from "@/modules/core/contracts/requester";
import { inject, injectable } from "tsyringe";
import { IInventoryContext, IProductDto, IStockEntryDto } from "../dtos/inventory.dto";
import { IListProductsFilters, IProductRepository } from "../repositories/product-repository";
import { InventoryCountStatus } from "../entities/inventory-count";
import { PurchaseEntryStatus } from "../entities/purchase-entry";
import { ISupplierChanges } from "../entities/supplier";
import { StockMovementType } from "../entities/stock-movement";
import { IMovementSearch } from "../repositories/product-repository";
import { InventoryCountUseCase } from "../use-cases/inventory-count.use-case";
import { InventoryReportsUseCase } from "../use-cases/inventory-reports.use-case";
import { IPurchaseDto, ProcurementUseCase } from "../use-cases/procurement.use-case";
import { SaveProductUseCase } from "../use-cases/save-product.use-case";
import { StockMovementUseCase } from "../use-cases/stock-movement.use-case";

/**
 * Estoque: quem acessa o módulo (dono ou operador de uma estação com Estoque)
 * cadastra produtos e lança entradas/acertos. Excluir produto é só do dono.
 */
@injectable()
export class InventoryService {
  constructor(
    @inject(CoreGateway) private readonly coreGateway: CoreGateway,
    @inject("productRepository") private readonly products: IProductRepository,
    @inject(SaveProductUseCase) private readonly saveProduct: SaveProductUseCase,
    @inject(StockMovementUseCase) private readonly stock: StockMovementUseCase,
    @inject(ProcurementUseCase) private readonly procurement: ProcurementUseCase,
    @inject(InventoryCountUseCase) private readonly counts: InventoryCountUseCase,
    @inject(InventoryReportsUseCase) private readonly reports: InventoryReportsUseCase,
  ) {}

  private requireManager(requester: IRequester, action: string) {
    if (!requester.canManageEstablishment) throw new ForbiddenError(`Só o dono do negócio pode ${action}.`);
  }

  private async resolve(requester: IRequester): Promise<IInventoryContext> {
    if (!requester.tenantId) throw new BadRequestError("Esta conta não está associada a um estabelecimento.");
    const establishment = await this.coreGateway.getPrimaryEstablishment(requester.tenantId);
    if (!establishment) throw new ResourceNotFoundError("Estabelecimento não encontrado.");
    return { tenantId: requester.tenantId, establishmentId: establishment.id };
  }

  async list(requester: IRequester, filters: IListProductsFilters) {
    const context = await this.resolve(requester);
    return { products: await this.products.list(context.establishmentId, filters) };
  }

  async get(requester: IRequester, productId: string) {
    const context = await this.resolve(requester);
    const product = await this.saveProduct.get(context, productId);
    return { product, movements: await this.products.listMovements(product.id, 30) };
  }

  async create(requester: IRequester, data: IProductDto) {
    return this.saveProduct.create(await this.resolve(requester), data, requester.accountId);
  }

  async update(requester: IRequester, productId: string, data: Partial<IProductDto>) {
    return this.saveProduct.update(await this.resolve(requester), productId, data);
  }

  async delete(requester: IRequester, productId: string) {
    if (!requester.canManageEstablishment) throw new ForbiddenError("Só o dono do negócio pode excluir produtos.");
    return this.saveProduct.delete(await this.resolve(requester), productId);
  }

  async registerStock(requester: IRequester, productId: string, data: IStockEntryDto) {
    return this.stock.register(await this.resolve(requester), productId, data, requester.accountId);
  }

  // ---- nomes de produtos (para listas que só guardam o id)

  async productNames(requester: IRequester) {
    const context = await this.resolve(requester);
    const products = await this.products.list(context.establishmentId);
    return Object.fromEntries(products.map((p) => [p.id, { name: p.name, unit: p.unit, stockQuantity: p.stockQuantity }]));
  }

  // ---- movimentações (kardex)

  async movements(requester: IRequester, search: { productId?: string; type?: StockMovementType; from?: string; to?: string }) {
    const context = await this.resolve(requester);
    const query: IMovementSearch = {
      productId: search.productId,
      types: search.type ? [search.type] : undefined,
      from: search.from ? new Date(`${search.from}T00:00:00-03:00`) : undefined,
      to: search.to ? new Date(new Date(`${search.to}T00:00:00-03:00`).getTime() + 24 * 60 * 60 * 1000) : undefined,
      limit: 500,
    };
    return { movements: await this.products.searchMovements(context.establishmentId, query) };
  }

  // ---- fornecedores

  async listSuppliers(requester: IRequester) {
    return { suppliers: await this.procurement.listSuppliers(await this.resolve(requester)) };
  }

  async createSupplier(requester: IRequester, data: ISupplierChanges & { name: string }) {
    return { supplier: await this.procurement.createSupplier(await this.resolve(requester), data) };
  }

  async updateSupplier(requester: IRequester, id: string, data: ISupplierChanges) {
    return { supplier: await this.procurement.updateSupplier(await this.resolve(requester), id, data) };
  }

  async deleteSupplier(requester: IRequester, id: string) {
    this.requireManager(requester, "excluir fornecedores");
    await this.procurement.deleteSupplier(await this.resolve(requester), id);
  }

  // ---- entradas de compra

  async listPurchases(requester: IRequester, status?: PurchaseEntryStatus) {
    return { purchases: await this.procurement.listPurchases(await this.resolve(requester), status) };
  }

  async getPurchase(requester: IRequester, id: string) {
    return { purchase: await this.procurement.getPurchase(await this.resolve(requester), id) };
  }

  async createPurchase(requester: IRequester, data: IPurchaseDto) {
    return { purchase: await this.procurement.createPurchase(await this.resolve(requester), data, requester.accountId) };
  }

  async updatePurchase(requester: IRequester, id: string, data: IPurchaseDto) {
    return { purchase: await this.procurement.updatePurchase(await this.resolve(requester), id, data) };
  }

  async postPurchase(requester: IRequester, id: string) {
    return { purchase: await this.procurement.postPurchase(await this.resolve(requester), id, requester.accountId) };
  }

  async cancelPurchase(requester: IRequester, id: string) {
    return { purchase: await this.procurement.cancelPurchase(await this.resolve(requester), id) };
  }

  // ---- inventário (contagem)

  async listCounts(requester: IRequester, status?: InventoryCountStatus) {
    return { counts: await this.counts.list(await this.resolve(requester), status) };
  }

  async getCount(requester: IRequester, id: string) {
    return { count: await this.counts.get(await this.resolve(requester), id) };
  }

  async startCount(requester: IRequester, data: { category?: string | null; notes?: string | null }) {
    return { count: await this.counts.start(await this.resolve(requester), data, requester.accountId) };
  }

  async setCounts(requester: IRequester, id: string, items: { productId: string; countedQuantity: number | null }[]) {
    return { count: await this.counts.setCounts(await this.resolve(requester), id, items) };
  }

  /** Finalizar mexe no saldo de muitos produtos de uma vez: decisão do dono. */
  async finishCount(requester: IRequester, id: string) {
    this.requireManager(requester, "finalizar o inventário");
    return { count: await this.counts.finish(await this.resolve(requester), id, requester.accountId) };
  }

  async cancelCount(requester: IRequester, id: string) {
    this.requireManager(requester, "cancelar o inventário");
    return { count: await this.counts.cancel(await this.resolve(requester), id) };
  }

  // ---- relatórios

  async reportValuation(requester: IRequester) {
    return this.reports.valuation(await this.resolve(requester));
  }

  async reportAbc(requester: IRequester, days?: number) {
    return this.reports.abc(await this.resolve(requester), days);
  }

  async reportReorder(requester: IRequester) {
    return this.reports.reorder(await this.resolve(requester));
  }

  async reportStale(requester: IRequester, days?: number) {
    return this.reports.stale(await this.resolve(requester), days);
  }
}
