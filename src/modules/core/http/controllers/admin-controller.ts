import { ModuleKey } from "@prisma/client";
import { FastifyReply, FastifyRequest } from "fastify";
import { container, injectable } from "tsyringe";
import { EnabledModulePresenter } from "@/modules/core/http/presenters/enabled-module-presenter";
import { TeamMemberPresenter } from "@/modules/core/http/presenters/team-member-presenter";
import { ConsultantService, ICreateConsultantDto } from "@/modules/core/services/admin/consultant-service";
import { TenantAdminService } from "@/modules/core/services/admin/tenant-admin-service";

@injectable()
export class AdminController {
  public async listTenants(req: FastifyRequest<{ Querystring: { search?: string } }>, reply: FastifyReply) {
    const { tenants } = await container.resolve(TenantAdminService).list(req.account, req.query.search);
    return reply.status(200).send({ tenants });
  }

  public async setTenantModule(
    req: FastifyRequest<{ Params: { tenantId: string; module: ModuleKey }; Body: { allowed: boolean } }>,
    reply: FastifyReply,
  ) {
    const { modules } = await container
      .resolve(TenantAdminService)
      .setModuleAllowed(req.account, req.params.tenantId, req.params.module, req.body.allowed);
    return reply.status(200).send({ modules: EnabledModulePresenter.toHttp(modules) });
  }

  public async listConsultants(req: FastifyRequest, reply: FastifyReply) {
    const { accounts } = await container.resolve(ConsultantService).list(req.account);
    return reply.status(200).send({ consultants: accounts.map(TeamMemberPresenter.toHttp) });
  }

  public async createConsultant(req: FastifyRequest<{ Body: ICreateConsultantDto }>, reply: FastifyReply) {
    const { account } = await container.resolve(ConsultantService).create(req.account, req.body);
    return reply.status(201).send({ consultant: TeamMemberPresenter.toHttp(account) });
  }
}
