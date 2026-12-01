import { FastifyInstance } from "fastify";
import { container } from "tsyringe";
import { authenticate } from "@/infra/http/middlewares/authenticate";
import { httpValidate } from "@/infra/http/middlewares/http-validate";
import { AdminController } from "@/modules/core/http/controllers/admin-controller";
import { TeamValidation } from "@/modules/core/http/validations/team-validation";

// Área da equipe Simplify. Checagem de papel (staff / super admin) fica nos services.
export async function adminRoutes(app: FastifyInstance) {
  const c = container.resolve(AdminController);

  app.get("/tenants", { preHandler: [authenticate] }, c.listTenants.bind(c));
  app.put(
    "/tenants/:tenantId/modules/:module",
    { preHandler: [authenticate, httpValidate(TeamValidation.setTenantModule())] },
    c.setTenantModule.bind(c),
  );
  app.get("/consultants", { preHandler: [authenticate] }, c.listConsultants.bind(c));
  app.post(
    "/consultants",
    { preHandler: [authenticate, httpValidate(TeamValidation.createConsultant())] },
    c.createConsultant.bind(c),
  );
}
