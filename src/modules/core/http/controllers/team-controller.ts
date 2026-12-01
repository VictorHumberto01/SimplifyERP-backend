import { FastifyReply, FastifyRequest } from "fastify";
import { container, injectable } from "tsyringe";
import { TeamMemberPresenter } from "@/modules/core/http/presenters/team-member-presenter";
import { ListTeamService } from "@/modules/core/services/team/list-team-service";
import { AdminPinService } from "@/modules/core/services/team/admin-pin-service";
import { ICreateOperatorDto, IUpdateOperatorDto, OperatorService } from "@/modules/core/services/team/operator-service";

type OperatorParams = { Params: { accountId: string } };

@injectable()
export class TeamController {
  public async list(req: FastifyRequest, reply: FastifyReply) {
    const { accounts } = await container.resolve(ListTeamService).execute(req.account);
    return reply.status(200).send({ members: accounts.map(TeamMemberPresenter.toHttp) });
  }

  public async createOperator(req: FastifyRequest<{ Body: ICreateOperatorDto }>, reply: FastifyReply) {
    const { account } = await container.resolve(OperatorService).create(req.account, req.body);
    return reply.status(201).send({ operator: TeamMemberPresenter.toHttp(account) });
  }

  public async updateOperator(req: FastifyRequest<OperatorParams & { Body: IUpdateOperatorDto }>, reply: FastifyReply) {
    const { account } = await container.resolve(OperatorService).update(req.account, req.params.accountId, req.body);
    return reply.status(200).send({ operator: TeamMemberPresenter.toHttp(account) });
  }

  public async setAdminPin(req: FastifyRequest<{ Body: { pin: string } }>, reply: FastifyReply) {
    await container.resolve(AdminPinService).set(req.account, req.body.pin);
    return reply.status(200).send({ hasPin: true });
  }

  public async removeOperator(req: FastifyRequest<OperatorParams>, reply: FastifyReply) {
    await container.resolve(OperatorService).remove(req.account, req.params.accountId);
    return reply.status(204).send();
  }
}
