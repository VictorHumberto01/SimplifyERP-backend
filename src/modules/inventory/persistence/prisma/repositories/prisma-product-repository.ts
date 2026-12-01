import { PrismaDatabaseSingleton } from "@/infra/database/prisma";
import { Prisma, Product as ProductRecord } from "@prisma/client";
import { injectable } from "tsyringe";
import { Product, ProductUnit } from "@/modules/inventory/entities/product";
import { IStockMovement, StockMovementType } from "@/modules/inventory/entities/stock-movement";
import {
  IListProductsFilters,
  INewStockMovement,
  IProductRepository,
} from "@/modules/inventory/repositories/product-repository";

function toDomain(record: ProductRecord): Product {
  return Product.create({ ...record, unit: record.unit as ProductUnit }, record.id);
}

@injectable()
export class PrismaProductRepository implements IProductRepository {
  private prisma = PrismaDatabaseSingleton.getInstance();

  async list(establishmentId: string, filters: IListProductsFilters = {}) {
    const term = filters.search?.trim();
    const records = await this.prisma.product.findMany({
      where: {
        establishmentId,
        deletedAt: null,
        ...(filters.activeOnly ? { active: true } : {}),
        ...(term
          ? {
              OR: [
                { name: { contains: term, mode: "insensitive" } },
                { sku: { equals: term, mode: "insensitive" } },
                { barcode: term },
                { category: { contains: term, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: [{ category: "asc" }, { name: "asc" }],
      take: 1000,
    });
    const products = records.map(toDomain);
    return filters.lowStock ? products.filter((p) => p.isLowStock) : products;
  }

  async getById(id: string) {
    const record = await this.prisma.product.findFirst({ where: { id, deletedAt: null } });
    return record ? toDomain(record) : null;
  }

  async getByCode(establishmentId: string, field: "sku" | "barcode", value: string) {
    const record = await this.prisma.product.findFirst({
      where: { establishmentId, deletedAt: null, [field]: { equals: value, mode: "insensitive" } },
    });
    return record ? toDomain(record) : null;
  }

  async save(product: Product) {
    const data = {
      tenantId: product.tenantId,
      establishmentId: product.establishmentId,
      name: product.name,
      sku: product.sku,
      barcode: product.barcode,
      category: product.category,
      unit: product.unit,
      priceCents: product.priceCents,
      costCents: product.costCents,
      trackStock: product.trackStock,
      minStock: product.minStock,
      active: product.active,
      deletedAt: product.deletedAt,
    };
    // O saldo não é gravado aqui: só muda por movimentação (applyMovement).
    await this.prisma.product.upsert({
      where: { id: product.id },
      update: data,
      create: { id: product.id, ...data, stockQuantity: product.stockQuantity, createdAt: product.createdAt },
    });
    return product;
  }

  async applyMovement(productId: string, movement: INewStockMovement): Promise<IStockMovement> {
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const product = await tx.product.update({
        where: { id: productId },
        data: { stockQuantity: { increment: movement.quantity } },
        select: { stockQuantity: true },
      });
      return tx.stockMovement.create({
        data: {
          productId,
          type: movement.type,
          quantity: movement.quantity,
          balanceAfter: product.stockQuantity,
          reason: movement.reason ?? null,
          referenceId: movement.referenceId ?? null,
          createdById: movement.createdById ?? null,
        },
      });
    });
  }

  async hasMovement(productId: string, type: StockMovementType, referenceId: string) {
    return (await this.prisma.stockMovement.count({ where: { productId, type, referenceId } })) > 0;
  }

  async listMovements(productId: string, limit = 50) {
    return this.prisma.stockMovement.findMany({ where: { productId }, orderBy: { createdAt: "desc" }, take: limit });
  }
}
