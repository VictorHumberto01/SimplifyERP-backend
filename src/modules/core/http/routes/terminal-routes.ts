import { FastifyInstance, FastifyRequest } from "fastify";
import { container } from "tsyringe";
import { httpValidate } from "@/infra/http/middlewares/http-validate";
import { DEVICE_TOKEN_HEADER, TerminalController } from "@/modules/core/http/controllers/terminal-controller";
import { TeamValidation } from "@/modules/core/http/validations/team-validation";

const errorResponseBuilder = (_req: FastifyRequest, context: { statusCode: number }) => ({
  statusCode: context.statusCode,
  message: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
});

// PIN é curto: o limite é por computador (token do dispositivo), não só por IP —
// num restaurante todas as estações costumam sair pelo mesmo IP.
const perDeviceKey = (req: FastifyRequest) => `${req.ip}:${String(req.headers[DEVICE_TOKEN_HEADER] ?? "")}`;

/** Rotas do computador da estação (sem login de e-mail). */
export async function terminalRoutes(app: FastifyInstance) {
  const c = container.resolve(TerminalController);

  app.post("/pair", {
    config: { rateLimit: { max: 10, timeWindow: "15 minutes", errorResponseBuilder } },
    preHandler: [httpValidate(TeamValidation.pairDevice())],
  }, c.pair.bind(c));

  app.get("/me", {
    config: { rateLimit: { max: 120, timeWindow: "1 minute", keyGenerator: perDeviceKey, errorResponseBuilder } },
  }, c.me.bind(c));

  app.post("/session", {
    config: { rateLimit: { max: 10, timeWindow: "5 minutes", keyGenerator: perDeviceKey, errorResponseBuilder } },
    preHandler: [httpValidate(TeamValidation.terminalSession())],
  }, c.session.bind(c));
}
