import { BadRequestError } from "@/core/errors/bad-request.error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { inject, injectable } from "tsyringe";
import { IInventoryContext } from "../dtos/inventory.dto";
import { PurchaseEntry, PurchaseEntryStatus } from "../entities/purchase-entry";
import { ISupplierChanges, Supplier } from "../entities/supplier";
import { IProductRepository } from "../repositories/product-repository";
import { IPurchaseEntryRepository, ISupplierRepository } from "../repositories/procurement-repositories";

export interface IPurchaseDto {
  supplierId?: string | null;
  documentNumber?: string | null;
  issuedAt?: string | null;
  notes?: string | null;
  items?: { productId: string; quantity: number; unitCostCents: number }[];
}

/** Fornecedores e entradas de mercadoria (compras). */
@injectable()
export class ProcurementUseCase {
  constructor(
    @inject("supplierRepository") private readonly suppliers: ISupplierRepository,
    @inject("purchaseEntryRepository") private readonly purchases: IPurchaseEntryRepository,
    @inject("productRepository") private readonly products: IProductRepository,
  ) {}

  // ---- fornecedores

  async getSupplier(context: IInventoryContext, id: string) {
    const supplier = await this.suppliers.getById(id);
    if (!supplier || supplier.establishmentId !== context.establishmentId) throw new ResourceNotFoundError("Fornecedor não encontrado.");
    return supplier;
  }

  listSuppliers(context: IInventoryContext) {
    return this.suppliers.list(context.establishmentId);
  }

  async createSupplier(context: IInventoryContext, data: ISupplierChanges & { name: string }) {
    const supplier = Supplier.create({ ...context, ...data });
    await this.suppliers.save(supplier);
    return supplier;
  }

  async updateSupplier(context: IInventoryContext, id: string, data: ISupplierChanges) {
    const supplier = await this.getSupplier(context, id);
    supplier.update(data);
    await this.suppliers.save(supplier);
    return supplier;
  }

  async deleteSupplier(context: IInventoryContext, id: string) {
    const supplier = await this.getSupplier(context, id);
    supplier.softDelete();
    await this.suppliers.save(supplier);
  }

  // ---- compras

  async getPurchase(context: IInventoryContext, id: string) {
    const entry = await this.purchases.getById(id);
    if (!entry || entry.establishmentId !== context.establishmentId) throw new ResourceNotFoundError("Entrada não encontrada.");
    return entry;
  }

  listPurchases(context: IInventoryContext, status?: PurchaseEntryStatus) {
    return this.purchases.list(context.establishmentId, status);
  }

  /** Fornecedor e produtos precisam ser deste estabelecimento. */
  private async validateRefs(context: IInventoryContext, data: IPurchaseDto) {
    if (data.supplierId) await this.getSupplier(context, data.supplierId);
    for (const item of data.items ?? []) {
      const product = await this.products.getById(item.productId);
      if (!product || product.establishmentId !== context.establishmentId) {
        throw new BadRequestError("Um dos produtos da entrada não existe neste estoque.");
      }
    }
  }

  private toDomainData(data: IPurchaseDto) {
    return {
      ...data,
      issuedAt: data.issuedAt === undefined ? undefined : data.issuedAt ? new Date(data.issuedAt) : null,
    };
  }

  async createPurchase(context: IInventoryContext, data: IPurchaseDto, createdById: string | null) {
    await this.validateRefs(context, data);
    const entry = PurchaseEntry.create({ ...context, createdById });
    entry.update(this.toDomainData(data));
    await this.purchases.save(entry);
    return entry;
  }

  async updatePurchase(context: IInventoryContext, id: string, data: IPurchaseDto) {
    const entry = await this.getPurchase(context, id);
    await this.validateRefs(context, data);
    entry.update(this.toDomainData(data));
    await this.purchases.save(entry);
    return entry;
  }

  /**
   * Lança a entrada: cada item entra no estoque e recalcula o custo médio
   * ponderado do produto (e registra o último custo de compra).
   */
  async postPurchase(context: IInventoryContext, id: string, postedById: string | null) {
    const entry = await this.getPurchase(context, id);
    entry.post(postedById);
    const reason = entry.documentNumber ? `Compra — NF ${entry.documentNumber}` : "Compra";
    for (const item of entry.items) {
      await this.products.applyPurchase(item.productId, {
        quantity: item.quantity,
        unitCostCents: item.unitCostCents,
        reason,
        referenceId: entry.id,
        createdById: postedById,
      });
    }
    await this.purchases.save(entry);
    return entry;
  }

  async cancelPurchase(context: IInventoryContext, id: string) {
    const entry = await this.getPurchase(context, id);
    entry.cancel();
    await this.purchases.save(entry);
    return entry;
  }
}
