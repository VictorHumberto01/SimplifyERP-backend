import { BadRequestError } from "@/core/errors/bad-request.error";
import { ForbiddenError } from "@/core/errors/forbidden-error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { IRequester } from "@/modules/core/contracts/requester";
import { inject, injectable } from "tsyringe";
import { IInventoryContext, IProductDto, IStockEntryDto } from "../dtos/inventory.dto";
import { IListProductsFilters, IProductRepository } from "../repositories/product-repository";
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
  ) {}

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
}
