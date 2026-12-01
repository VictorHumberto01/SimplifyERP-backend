import { FastifyInstance, FastifyRequest } from "fastify";
import { container } from "tsyringe";
import { ModuleKey } from "@prisma/client";
import { IRoute } from "@/core/types/route";
import { authenticate } from "@/infra/http/middlewares/authenticate";
import { httpValidate } from "@/infra/http/middlewares/http-validate";
import { requireModule } from "@/infra/http/middlewares/require-module";
import { PosController } from "@/modules/pos/http/controllers/pos-controller";
import { PosValidation as V } from "@/modules/pos/http/validations/pos-validation";

const guard = [authenticate, requireModule(ModuleKey.POS)];

// Cancelamento e estorno aceitam PIN de administrador: limita tentativas por conta para não virar força bruta.
const adminPinRateLimit = {
  rateLimit: {
    max: 10,
    timeWindow: "5 minutes",
    keyGenerator: (req: FastifyRequest) => `${req.ip}:${req.headers.authorization ?? ""}`,
    errorResponseBuilder: (_req: FastifyRequest, context: { statusCode: number }) => ({
      statusCode: context.statusCode,
      message: "Muitas tentativas com PIN de administrador. Aguarde alguns minutos.",
    }),
  },
};

async function posRoutes(app: FastifyInstance) {
  const c = container.resolve(PosController);

  app.get("/tabs", { preHandler: guard }, c.listOpen.bind(c));
  app.post("/tabs", { preHandler: [...guard, httpValidate(V.openTab())] }, c.open.bind(c));
  app.get("/tabs/:tabId", { preHandler: [...guard, httpValidate(V.tabParam())] }, c.get.bind(c));
  app.post("/tabs/:tabId/items", { preHandler: [...guard, httpValidate(V.addItem())] }, c.addItem.bind(c));
  app.patch("/tabs/:tabId/items/:itemId", { preHandler: [...guard, httpValidate(V.updateItem())] }, c.updateItem.bind(c));
  app.delete("/tabs/:tabId/items/:itemId", { preHandler: [...guard, httpValidate(V.itemParam())] }, c.removeItem.bind(c));
  app.put("/tabs/:tabId/discount", { preHandler: [...guard, httpValidate(V.setDiscount())] }, c.setDiscount.bind(c));
  app.post("/tabs/:tabId/payments", { preHandler: [...guard, httpValidate(V.registerPayment())] }, c.registerPayment.bind(c));
  app.post(
    "/tabs/:tabId/payments/:paymentId/refund",
    { config: adminPinRateLimit, preHandler: [...guard, httpValidate(V.refundPayment())] },
    c.refundPayment.bind(c),
  );
  app.post("/tabs/:tabId/close", { preHandler: [...guard, httpValidate(V.tabParam())] }, c.close.bind(c));
  app.post(
    "/tabs/:tabId/cancel",
    { config: adminPinRateLimit, preHandler: [...guard, httpValidate(V.cancelTab())] },
    c.cancel.bind(c),
  );
  app.get("/catalog", { preHandler: guard }, c.catalog.bind(c));
  app.get("/summary", { preHandler: guard }, c.summary.bind(c));
  app.get("/stream", { preHandler: guard }, c.stream.bind(c));
}

export const posModuleRoutes: IRoute[] = [{ path: "/v1/pos", route: posRoutes }];
