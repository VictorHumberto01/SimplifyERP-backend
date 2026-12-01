import { FastifyInstance } from "fastify";
import { container } from "tsyringe";
import { ModuleKey } from "@prisma/client";
import { authenticate } from "@/infra/http/middlewares/authenticate";
import { httpValidate } from "@/infra/http/middlewares/http-validate";
import { requireModule } from "@/infra/http/middlewares/require-module";
import { MenuController } from "@/modules/digital-menu/http/controllers/menu-controller";
import { TableController } from "@/modules/digital-menu/http/controllers/table-controller";
import { KitchenController } from "@/modules/digital-menu/http/controllers/kitchen-controller";
import { DigitalMenuValidation as V } from "@/modules/digital-menu/http/validations/digital-menu-validation";

const guard = [authenticate, requireModule(ModuleKey.DIGITAL_MENU)];

export async function menuRoutes(app: FastifyInstance) {
  const c = container.resolve(MenuController);

  app.get("/", { preHandler: guard }, c.get.bind(c));
  app.patch("/", { preHandler: [...guard, httpValidate(V.setPublished())] }, c.setPublished.bind(c));
  app.post("/items", { preHandler: [...guard, httpValidate(V.createItem())] }, c.addItem.bind(c));
  app.patch("/items/:itemId", { preHandler: [...guard, httpValidate(V.updateItem())] }, c.updateItem.bind(c));
  app.delete("/items/:itemId", { preHandler: [...guard, httpValidate(V.itemParam())] }, c.removeItem.bind(c));
}

export async function tableRoutes(app: FastifyInstance) {
  const c = container.resolve(TableController);

  app.get("/", { preHandler: guard }, c.list.bind(c));
  app.post("/", { preHandler: [...guard, httpValidate(V.createTable())] }, c.create.bind(c));
  app.patch("/:tableId", { preHandler: [...guard, httpValidate(V.updateTable())] }, c.rename.bind(c));
  app.delete("/:tableId", { preHandler: [...guard, httpValidate(V.tableParam())] }, c.delete.bind(c));
  app.post("/:tableId/qr-code", { preHandler: [...guard, httpValidate(V.tableParam())] }, c.regenerateQrCode.bind(c));
}

export async function kitchenRoutes(app: FastifyInstance) {
  const c = container.resolve(KitchenController);

  app.get("/board", { preHandler: guard }, c.board.bind(c));
  app.patch(
    "/orders/:orderId/status",
    { preHandler: [...guard, httpValidate(V.changeOrderStatus())] },
    c.changeStatus.bind(c),
  );
  app.get("/settings", { preHandler: guard }, c.getSettings.bind(c));
  app.put("/settings", { preHandler: [...guard, httpValidate(V.kitchenSettings())] }, c.updateSettings.bind(c));
  app.get("/stream", { preHandler: guard }, c.stream.bind(c));
}
