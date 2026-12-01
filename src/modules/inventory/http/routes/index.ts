import { FastifyInstance } from "fastify";
import { container } from "tsyringe";
import { ModuleKey } from "@prisma/client";
import { IRoute } from "@/core/types/route";
import { authenticate } from "@/infra/http/middlewares/authenticate";
import { httpValidate } from "@/infra/http/middlewares/http-validate";
import { requireModule } from "@/infra/http/middlewares/require-module";
import { InventoryController } from "@/modules/inventory/http/controllers/inventory-controller";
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
}

export const inventoryModuleRoutes: IRoute[] = [{ path: "/v1/inventory", route: inventoryRoutes }];
