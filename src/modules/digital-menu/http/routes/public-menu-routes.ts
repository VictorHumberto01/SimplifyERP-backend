import { FastifyInstance, FastifyRequest } from "fastify";
import { container } from "tsyringe";
import { httpValidate } from "@/infra/http/middlewares/http-validate";
import { PublicMenuController } from "@/modules/digital-menu/http/controllers/public-menu-controller";
import { DigitalMenuValidation as V } from "@/modules/digital-menu/http/validations/digital-menu-validation";

const rateLimitMessage = "Muitas tentativas em pouco tempo. Aguarde um instante e tente novamente.";
const errorResponseBuilder = (_req: FastifyRequest, context: { statusCode: number }) => ({
  statusCode: context.statusCode,
  message: rateLimitMessage,
});

// Clientes de um mesmo restaurante costumam sair pelo mesmo IP (Wi-Fi da casa),
// então o limite de envio de pedidos é por IP + mesa, não só por IP.
const perTableKey = (req: FastifyRequest) => `${req.ip}:${(req.params as { token?: string }).token ?? ""}`;

/** Rotas sem login usadas pelo cliente que escaneou o QR Code da mesa. */
export async function publicMenuRoutes(app: FastifyInstance) {
  const c = container.resolve(PublicMenuController);

  app.get(
    "/tables/:token/menu",
    {
      config: { rateLimit: { max: 120, timeWindow: "1 minute", errorResponseBuilder } },
      preHandler: [httpValidate(V.publicToken())],
    },
    c.getMenu.bind(c),
  );

  app.post(
    "/tables/:token/orders",
    {
      config: { rateLimit: { max: 10, timeWindow: "5 minutes", keyGenerator: perTableKey, errorResponseBuilder } },
      preHandler: [httpValidate(V.publicOrder())],
    },
    c.placeOrder.bind(c),
  );

  app.get(
    "/tables/:token/orders/:orderId",
    {
      config: { rateLimit: { max: 120, timeWindow: "1 minute", keyGenerator: perTableKey, errorResponseBuilder } },
      preHandler: [httpValidate(V.publicOrderParam())],
    },
    c.getOrder.bind(c),
  );
}
