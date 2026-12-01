import { BadRequestError } from "@/core/errors/bad-request.error";
import { ForbiddenError } from "@/core/errors/forbidden-error";
import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { IRequester } from "@/modules/core/contracts/requester";
import { ProductCatalogGateway } from "../contracts/product-catalog-gateway";
import { Product } from "../entities/product";
import { InMemoryProductRepository } from "../tests/in-memory-product-repository";
import {
  InMemoryInventoryCountRepository,
  InMemoryPurchaseEntryRepository,
  InMemorySupplierRepository,
} from "../tests/in-memory-procurement-repositories";
import { InventoryCountUseCase } from "../use-cases/inventory-count.use-case";
import { InventoryReportsUseCase } from "../use-cases/inventory-reports.use-case";
import { ProcurementUseCase } from "../use-cases/procurement.use-case";
import { SaveProductUseCase } from "../use-cases/save-product.use-case";
import { StockMovementUseCase } from "../use-cases/stock-movement.use-case";
import { InventoryService } from "./inventory-service";

const owner: IRequester = { accountId: "owner", tenantId: "tenant-1", canManageEstablishment: true, workstationId: null };
const clerk: IRequester = { accountId: "clerk", tenantId: "tenant-1", canManageEstablishment: false, workstationId: null };
const context = { tenantId: "tenant-1", establishmentId: "est-tenant-1" };

function build() {
  const gateway = {
    getPrimaryEstablishment: async (tenantId: string) => ({ id: `est-${tenantId}`, tenantId, name: "Mercado" }),
  } as unknown as CoreGateway;
  const products = new InMemoryProductRepository();
  const suppliers = new InMemorySupplierRepository();
  const save = new SaveProductUseCase(products);
  const stock = new StockMovementUseCase(products, save);
  const service = new InventoryService(
    gateway,
    products,
    save,
    stock,
    new ProcurementUseCase(suppliers, new InMemoryPurchaseEntryRepository(), products),
    new InventoryCountUseCase(new InMemoryInventoryCountRepository(), products),
    new InventoryReportsUseCase(products, suppliers),
  );
  return { service, products, stock, catalog: new ProductCatalogGateway(products) };
}

describe("Professional inventory", () => {
  it("weighted average cost: (saldo × custo + qtd × custo da nota) ÷ (saldo + qtd)", () => {
    expect(Product.weightedAverageCost(10, 500, 10, 700)).toBe(600);
    expect(Product.weightedAverageCost(0, 500, 5, 900)).toBe(900);
    expect(Product.weightedAverageCost(-3, 500, 5, 900)).toBe(900);
    expect(Product.weightedAverageCost(4, null, 2, 300)).toBe(300);
  });

  it("a posted purchase brings stock in, recalculates average cost and becomes immutable", async () => {
    const { service } = build();
    const { supplier } = await service.createSupplier(clerk, { name: "Distribuidora Alfa", document: "12.345.678/0001-90" });
    expect(supplier.document).toBe("12345678000190");
    const { product } = await service.create(clerk, { name: "Arroz 5kg", priceCents: 2799, supplierId: supplier.id });

    const { purchase: first } = await service.createPurchase(clerk, {
      supplierId: supplier.id,
      documentNumber: "1001",
      items: [{ productId: product.id, quantity: 10, unitCostCents: 2000 }],
    });
    expect(first.totalCents).toBe(20000);
    await service.postPurchase(clerk, first.id);

    const { purchase: second } = await service.createPurchase(clerk, { items: [{ productId: product.id, quantity: 10, unitCostCents: 2200 }] });
    await service.postPurchase(clerk, second.id);

    const { product: after, movements } = await service.get(owner, product.id);
    expect(after.stockQuantity).toBe(20);
    expect(after.costCents).toBe(2100);
    expect(after.lastPurchaseCostCents).toBe(2200);
    expect(after.marginPercent).toBe(25);
    expect(movements.map((m) => m.type)).toEqual(["PURCHASE", "PURCHASE"]);

    await expect(service.updatePurchase(clerk, first.id, { notes: "x" })).rejects.toThrow(BadRequestError);
    await expect(service.postPurchase(clerk, first.id)).rejects.toThrow(BadRequestError);
    const { purchase: empty } = await service.createPurchase(clerk, {});
    await expect(service.postPurchase(clerk, empty.id)).rejects.toThrow(BadRequestError);
  });

  it("losses and internal use leave stock at the average cost and require a reason", async () => {
    const { service } = build();
    const { product } = await service.create(owner, { name: "Leite", priceCents: 599, costCents: 400, initialStock: 10 });
    await expect(service.registerStock(clerk, product.id, { type: "LOSS", quantity: 2 })).rejects.toThrow(BadRequestError);
    const { movement } = await service.registerStock(clerk, product.id, { type: "LOSS", quantity: 2, reason: "Vencido" });
    expect(movement).toMatchObject({ type: "LOSS", quantity: -2, unitCostCents: 400, balanceAfter: 8 });
    const { movement: use } = await service.registerStock(clerk, product.id, { type: "INTERNAL_USE", quantity: 1, reason: "Café da equipe" });
    expect(use.balanceAfter).toBe(7);
  });

  it("inventory count adjusts only the counted differences; finishing is the owner's call", async () => {
    const { service } = build();
    const { product: a } = await service.create(owner, { name: "Café", priceCents: 1890, category: "Mercearia", initialStock: 12 });
    const { product: b } = await service.create(owner, { name: "Açúcar", priceCents: 599, category: "Mercearia", initialStock: 5 });
    await service.create(owner, { name: "Sabão", priceCents: 450, category: "Limpeza", initialStock: 3 });

    const { count } = await service.startCount(clerk, { category: "mercearia" });
    expect(count.items).toHaveLength(2);

    await service.setCounts(clerk, count.id, [{ productId: a.id, countedQuantity: 10 }]);
    await expect(service.finishCount(clerk, count.id)).rejects.toThrow(ForbiddenError);
    const { count: done } = await service.finishCount(owner, count.id);

    expect(done.items.find((i) => i.productId === a.id)).toMatchObject({ expectedQuantity: 12, countedQuantity: 10 });
    expect((await service.get(owner, a.id)).product.stockQuantity).toBe(10);
    expect((await service.get(owner, b.id)).product.stockQuantity).toBe(5); // não contado, não mexe
    await expect(service.setCounts(clerk, count.id, [{ productId: b.id, countedQuantity: 1 }])).rejects.toThrow(BadRequestError);
  });

  it("reports: valuation, ABC with margin, reorder suggestion and stale products; CMV per sale", async () => {
    const { service, stock, catalog } = build();
    const { supplier } = await service.createSupplier(owner, { name: "Fornecedor X" });
    const { product: rice } = await service.create(owner, { name: "Arroz", priceCents: 3000, costCents: 2000, initialStock: 20, minStock: 5, maxStock: 30, supplierId: supplier.id });
    const { product: beans } = await service.create(owner, { name: "Feijão", priceCents: 1000, costCents: 600, initialStock: 6, minStock: 6, maxStock: 20 });
    await service.create(owner, { name: "Vela", priceCents: 500, costCents: 200, initialStock: 4 });

    await stock.consumeForSale(context, "sale-1", [{ productId: rice.id, quantity: 8, unitPriceCents: 3000 }]);
    await stock.consumeForSale(context, "sale-2", [{ productId: beans.id, quantity: 2, unitPriceCents: 1000 }]);

    const valuation = await service.reportValuation(owner);
    expect(valuation.totalCostCents).toBe(12 * 2000 + 4 * 600 + 4 * 200);

    const abc = await service.reportAbc(owner, 30);
    // Arroz = 92% do faturamento (A); Feijão começa em 92% acumulado (< 95%) → B.
    expect(abc.rows.map((r) => `${r.name}:${r.abcClass}`)).toEqual(["Arroz:A", "Feijão:B"]);
    expect(abc.rows[0]).toMatchObject({ quantity: 8, revenueCents: 24000, costCents: 16000, marginCents: 8000 });

    const reorder = await service.reportReorder(owner);
    expect(reorder.rows.map((r) => `${r.name}:${r.suggestedQuantity}`)).toEqual(["Feijão:16"]);

    const stale = await service.reportStale(owner, 30);
    expect(stale.rows.map((r) => r.name)).toEqual(["Vela"]);

    const cmv = await catalog.costOfSales(context.establishmentId, ["sale-1", "sale-2", "sale-x"]);
    expect(cmv.bySale).toEqual({ "sale-1": 16000, "sale-2": 1200 });
    expect(cmv.totalCostCents).toBe(17200);
  });
});
