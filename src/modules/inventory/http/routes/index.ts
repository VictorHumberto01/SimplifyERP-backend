import { FastifyInstance } from "fastify";
import { container } from "tsyringe";
import { ModuleKey } from "@prisma/client";
import { IRoute } from "@/core/types/route";
import { authenticate } from "@/infra/http/middlewares/authenticate";
import { httpValidate } from "@/infra/http/middlewares/http-validate";
import { requireModule } from "@/infra/http/middlewares/require-module";
import { InventoryController } from "@/modules/inventory/http/controllers/inventory-controller";
import { ProcurementController } from "@/modules/inventory/http/controllers/procurement-controller";
import { InventoryValidation as V } from "@/modules/inventory/http/validations/inventory-validation";

const guard = [authenticate, requireModule(ModuleKey.INVENTORY)];

async function inventoryRoutes(app: FastifyInstance) {
  const c = container.resolve(InventoryController);

  app.get("/products", { preHandler: guard }, c.list.bind(c));
  app.post("/products", { preHandler: [...guard, httpValidate(V.createProduct())] }, c.create.bind(c));
  app.get("/products/:productId", { preHandler: [...guard, httpValidate(V.productParam())] }, c.get.bind(c));
  app.patch("/products/:productId", { preHandler: [...guard, httpValidate(V.updateProduct())] }, c.update.bind(c));
  app.delete("/products/:productId", { preHandler: [...guard, httpValidate(V.productParam())] }, c.delete.bind(c));
  app.post("/products/:productId/stock", { preHandler: [...guard, httpValidate(V.stockEntry())] }, c.registerStock.bind(c));

  const p = container.resolve(ProcurementController);
  const id = [...guard, httpValidate(V.idParam())];

  app.get("/suppliers", { preHandler: guard }, p.listSuppliers.bind(p));
  app.post("/suppliers", { preHandler: [...guard, httpValidate(V.supplier(true))] }, p.createSupplier.bind(p));
  app.patch("/suppliers/:id", { preHandler: [...guard, httpValidate(V.supplier(false))] }, p.updateSupplier.bind(p));
  app.delete("/suppliers/:id", { preHandler: id }, p.deleteSupplier.bind(p));

  app.get("/purchases", { preHandler: guard }, p.listPurchases.bind(p));
  app.post("/purchases", { preHandler: [...guard, httpValidate(V.purchase(false))] }, p.createPurchase.bind(p));
  app.get("/purchases/:id", { preHandler: id }, p.getPurchase.bind(p));
  app.patch("/purchases/:id", { preHandler: [...guard, httpValidate(V.purchase(true))] }, p.updatePurchase.bind(p));
  app.post("/purchases/:id/post", { preHandler: id }, p.postPurchase.bind(p));
  app.post("/purchases/:id/cancel", { preHandler: id }, p.cancelPurchase.bind(p));

  app.get("/counts", { preHandler: guard }, p.listCounts.bind(p));
  app.post("/counts", { preHandler: [...guard, httpValidate(V.startCount())] }, p.startCount.bind(p));
  app.get("/counts/:id", { preHandler: id }, p.getCount.bind(p));
  app.put("/counts/:id/items", { preHandler: [...guard, httpValidate(V.setCounts())] }, p.setCounts.bind(p));
  app.post("/counts/:id/finish", { preHandler: id }, p.finishCount.bind(p));
  app.post("/counts/:id/cancel", { preHandler: id }, p.cancelCount.bind(p));

  app.get("/movements", { preHandler: guard }, p.movements.bind(p));
  app.get("/reports/valuation", { preHandler: guard }, p.valuation.bind(p));
  app.get("/reports/abc", { preHandler: guard }, p.abc.bind(p));
  app.get("/reports/reorder", { preHandler: guard }, p.reorder.bind(p));
  app.get("/reports/stale", { preHandler: guard }, p.stale.bind(p));
}

export const inventoryModuleRoutes: IRoute[] = [{ path: "/v1/inventory", route: inventoryRoutes }];
