import { FastifyInstance } from "fastify";
import { container } from "tsyringe";
import { ModuleController } from "@/modules/core/http/controllers/module-controller";
import { TeamController } from "@/modules/core/http/controllers/team-controller";
import { WorkstationController } from "@/modules/core/http/controllers/workstation-controller";
import { authenticate } from "@/infra/http/middlewares/authenticate";
import { httpValidate } from "@/infra/http/middlewares/http-validate";
import { ModuleValidation } from "@/modules/core/http/validations/module-validation";
import { TeamValidation } from "@/modules/core/http/validations/team-validation";

export async function moduleRoutes(app: FastifyInstance) {
  const controller = container.resolve(ModuleController);
  const teamController = container.resolve(TeamController);
  const workstationController = container.resolve(WorkstationController);

  app.get("/modules", { preHandler: [authenticate] }, controller.list.bind(controller));

  app.patch("/modules/:module", {
    preHandler: [authenticate, httpValidate(ModuleValidation.toggle())],
  }, controller.toggle.bind(controller));

  app.get("/team", { preHandler: [authenticate] }, teamController.list.bind(teamController));

  app.post("/team/operators", {
    preHandler: [authenticate, httpValidate(TeamValidation.createOperator())],
  }, teamController.createOperator.bind(teamController));

  app.put("/team/admin-pin", {
    preHandler: [authenticate, httpValidate(TeamValidation.adminPin())],
  }, teamController.setAdminPin.bind(teamController));

  app.patch("/team/operators/:accountId", {
    preHandler: [authenticate, httpValidate(TeamValidation.updateOperator())],
  }, teamController.updateOperator.bind(teamController));

  app.delete("/team/operators/:accountId", {
    preHandler: [authenticate, httpValidate(TeamValidation.operatorParam())],
  }, teamController.removeOperator.bind(teamController));

  app.get("/workstations", { preHandler: [authenticate] }, workstationController.list.bind(workstationController));

  app.post("/workstations", {
    preHandler: [authenticate, httpValidate(TeamValidation.createWorkstation())],
  }, workstationController.create.bind(workstationController));

  app.patch("/workstations/:workstationId", {
    preHandler: [authenticate, httpValidate(TeamValidation.updateWorkstation())],
  }, workstationController.update.bind(workstationController));

  app.delete("/workstations/:workstationId", {
    preHandler: [authenticate, httpValidate(TeamValidation.workstationParam())],
  }, workstationController.delete.bind(workstationController));

  app.post("/workstations/:workstationId/pairing-code", {
    preHandler: [authenticate, httpValidate(TeamValidation.workstationParam())],
  }, workstationController.generatePairingCode.bind(workstationController));

  app.delete("/workstations/:workstationId/device", {
    preHandler: [authenticate, httpValidate(TeamValidation.workstationParam())],
  }, workstationController.unpair.bind(workstationController));
}
