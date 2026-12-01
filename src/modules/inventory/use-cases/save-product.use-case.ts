import { DuplicateResourceError } from "@/core/errors/duplicate-resource-error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { inject, injectable } from "tsyringe";
import { IInventoryContext, IProductDto } from "../dtos/inventory.dto";
import { Product } from "../entities/product";
import { StockMovementType } from "../entities/stock-movement";
import { IProductRepository } from "../repositories/product-repository";

/** Cadastro de produtos: SKU e código de barras são únicos no estabelecimento. */
@injectable()
export class SaveProductUseCase {
  constructor(@inject("productRepository") private readonly products: IProductRepository) {}

  async get(context: IInventoryContext, productId: string) {
    const product = await this.products.getById(productId);
    if (!product || product.establishmentId !== context.establishmentId) {
      throw new ResourceNotFoundError("Produto não encontrado.");
    }
    return product;
  }

  private async assertCodesAreFree(context: IInventoryContext, product: Product) {
    for (const field of ["sku", "barcode"] as const) {
      const value = product[field];
      if (!value) continue;
      const other = await this.products.getByCode(context.establishmentId, field, value);
      if (other && other.id !== product.id) {
        throw new DuplicateResourceError(
          `${field === "sku" ? "O código (SKU)" : "O código de barras"} "${value}" já é usado por "${other.name}".`,
        );
      }
    }
  }

  async create(context: IInventoryContext, { initialStock, ...data }: IProductDto, createdById: string | null) {
    const product = Product.create({ ...context, ...data });
    await this.assertCodesAreFree(context, product);
    await this.products.save(product);

    if (initialStock && initialStock > 0 && product.trackStock) {
      await this.products.applyMovement(product.id, {
        type: StockMovementType.IN,
        quantity: initialStock,
        reason: "Saldo inicial",
        createdById,
      });
    }
    return { product: (await this.products.getById(product.id)) ?? product };
  }

  async update(context: IInventoryContext, productId: string, changes: Partial<IProductDto>) {
    const product = await this.get(context, productId);
    product.update(changes);
    await this.assertCodesAreFree(context, product);
    await this.products.save(product);
    return { product };
  }

  async delete(context: IInventoryContext, productId: string) {
    const product = await this.get(context, productId);
    product.softDelete();
    await this.products.save(product);
  }
}
