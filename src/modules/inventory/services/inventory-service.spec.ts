import { BadRequestError } from "@/core/errors/bad-request.error";
import { DuplicateResourceError } from "@/core/errors/duplicate-resource-error";
import { ForbiddenError } from "@/core/errors/forbidden-error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { IRequester } from "@/modules/core/contracts/requester";
import {
  InMemoryInventoryCountRepository,
  InMemoryPurchaseEntryRepository,
  InMemorySupplierRepository,
} from "../tests/in-memory-procurement-repositories";
import { InMemoryProductRepository } from "../tests/in-memory-product-repository";
import { InventoryCountUseCase } from "../use-cases/inventory-count.use-case";
import { InventoryReportsUseCase } from "../use-cases/inventory-reports.use-case";
import { ProcurementUseCase } from "../use-cases/procurement.use-case";
import { SaveProductUseCase } from "../use-cases/save-product.use-case";
import { StockMovementUseCase } from "../use-cases/stock-movement.use-case";
import { InventoryService } from "./inventory-service";

const owner: IRequester = { accountId: "owner", tenantId: "tenant-1", canManageEstablishment: true, workstationId: null };
const stockClerk: IRequester = { accountId: "clerk", tenantId: "tenant-1", canManageEstablishment: false, workstationId: null };
const otherTenant: IRequester = { accountId: "x", tenantId: "tenant-2", canManageEstablishment: true, workstationId: null };

function build() {
  const gateway = {
    getPrimaryEstablishment: async (tenantId: string) => ({ id: `est-${tenantId}`, tenantId, name: "Mercado" }),
  } as unknown as CoreGateway;
  const products = new InMemoryProductRepository();
  const save = new SaveProductUseCase(products);
  const stock = new StockMovementUseCase(products, save);
  const suppliers = new InMemorySupplierRepository();
  const procurement = new ProcurementUseCase(suppliers, new InMemoryPurchaseEntryRepository(), products);
  const counts = new InventoryCountUseCase(new InMemoryInventoryCountRepository(), products);
  const reports = new InventoryReportsUseCase(products, suppliers);
  const service = new InventoryService(gateway, products, save, stock, procurement, counts, reports);
  return { service, products, stock };
}

describe("InventoryService", () => {
  it("registers products with initial stock and keeps SKU/barcode unique per establishment", async () => {
    const { service, products } = build();
    const { product } = await service.create(stockClerk, {
      name: "Café 500g",
      sku: "CAF-500",
      barcode: "7896005800027",
      category: "Mercearia",
      priceCents: 1890,
      minStock: 5,
      initialStock: 12,
    });
    expect(product.stockQuantity).toBe(12);
    expect(products.movements[0]).toMatchObject({ type: "IN", quantity: 12, reason: "Saldo inicial" });

    await expect(service.create(stockClerk, { name: "Outro café", barcode: "7896005800027", priceCents: 100 })).rejects.toThrow(
      DuplicateResourceError,
    );
    await expect(service.create(stockClerk, { name: "Outro café", sku: "caf-500", priceCents: 100 })).rejects.toThrow(
      DuplicateResourceError,
    );
    // Outro estabelecimento pode repetir os códigos.
    await expect(service.create(otherTenant, { name: "Café", barcode: "7896005800027", priceCents: 100 })).resolves.toBeDefined();
  });

  it("validates product data", async () => {
    const { service } = build();
    await expect(service.create(owner, { name: "X", priceCents: 100 })).rejects.toThrow(BadRequestError);
    await expect(service.create(owner, { name: "Pão", priceCents: 1.5 })).rejects.toThrow(BadRequestError);
    await expect(service.create(owner, { name: "Pão", priceCents: 100, barcode: "12 34" })).rejects.toThrow(BadRequestError);
  });

  it("stock entries add, adjustments require a reason, low stock is flagged", async () => {
    const { service } = build();
    const { product } = await service.create(owner, { name: "Leite 1L", priceCents: 599, minStock: 6 });
    expect(product.isLowStock).toBe(true);

    await service.registerStock(stockClerk, product.id, { type: "IN", quantity: 24, reason: "NF 1234" });
    await expect(service.registerStock(stockClerk, product.id, { type: "ADJUSTMENT", quantity: -2 })).rejects.toThrow(
      BadRequestError,
    );
    await expect(service.registerStock(stockClerk, product.id, { type: "IN", quantity: -1 })).rejects.toThrow(BadRequestError);
    const { product: after } = await service.registerStock(stockClerk, product.id, {
      type: "ADJUSTMENT",
      quantity: -20,
      reason: "Avaria",
    });
    expect(after.stockQuantity).toBe(4);
    expect(after.isLowStock).toBe(true);

    const { movements } = await service.get(owner, product.id);
    expect(movements.map((m) => m.balanceAfter)).toEqual([4, 24]);
    expect((await service.list(owner, { lowStock: true })).products).toHaveLength(1);
  });

  it("selling without stock is allowed (balance goes negative) and repeated events don't double count", async () => {
    const { service, stock } = build();
    const { product } = await service.create(owner, { name: "Pilha AA", priceCents: 990, initialStock: 1 });
    const context = { tenantId: "tenant-1", establishmentId: "est-tenant-1" };
    await stock.consumeForSale(context, "sale-1", [{ productId: product.id, quantity: 2 }, { productId: product.id, quantity: 1 }]);
    await stock.consumeForSale(context, "sale-1", [{ productId: product.id, quantity: 3 }]);
    expect((await service.get(owner, product.id)).product.stockQuantity).toBe(-2);
  });

  it("only the owner deletes; tenants are isolated", async () => {
    const { service } = build();
    const { product } = await service.create(owner, { name: "Sabão", priceCents: 450 });
    await expect(service.get(otherTenant, product.id)).rejects.toThrow(ResourceNotFoundError);
    await expect(service.delete(stockClerk, product.id)).rejects.toThrow(ForbiddenError);
    await service.delete(owner, product.id);
    await expect(service.get(owner, product.id)).rejects.toThrow(ResourceNotFoundError);
  });
});
