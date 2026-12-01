import { FastifyReply, FastifyRequest } from "fastify";
import { container, injectable } from "tsyringe";
import { TeamMemberPresenter } from "@/modules/core/http/presenters/team-member-presenter";
import { WorkstationPresenter } from "@/modules/core/http/presenters/workstation-presenter";
import { IWorkstationDto, WorkstationService } from "@/modules/core/services/workstation/workstation-service";

type Params = { Params: { workstationId: string } };

@injectable()
export class WorkstationController {
  public async list(req: FastifyRequest, reply: FastifyReply) {
    const { workstations, operators } = await container.resolve(WorkstationService).list(req.account);
    return reply.status(200).send({
      workstations: workstations.map(WorkstationPresenter.toHttp),
      operators: operators.map((operator) => ({
        ...TeamMemberPresenter.toHttp(operator),
        workstationIds: workstations.filter((w) => w.allowsOperator(operator.id)).map((w) => w.id),
      })),
    });
  }

  public async create(req: FastifyRequest<{ Body: IWorkstationDto }>, reply: FastifyReply) {
    const { workstation } = await container.resolve(WorkstationService).create(req.account, req.body);
    return reply.status(201).send({ workstation: WorkstationPresenter.toHttp(workstation) });
  }

  public async update(req: FastifyRequest<Params & { Body: Partial<IWorkstationDto> }>, reply: FastifyReply) {
    const { workstation } = await container
      .resolve(WorkstationService)
      .update(req.account, req.params.workstationId, req.body);
    return reply.status(200).send({ workstation: WorkstationPresenter.toHttp(workstation) });
  }

  public async delete(req: FastifyRequest<Params>, reply: FastifyReply) {
    await container.resolve(WorkstationService).delete(req.account, req.params.workstationId);
    return reply.status(204).send();
  }

  public async generatePairingCode(req: FastifyRequest<Params>, reply: FastifyReply) {
    const { workstation, code, expiresAt } = await container
      .resolve(WorkstationService)
      .generatePairingCode(req.account, req.params.workstationId);
    return reply.status(201).send({ workstation: WorkstationPresenter.toHttp(workstation), code, expiresAt });
  }

  public async unpair(req: FastifyRequest<Params>, reply: FastifyReply) {
    const { workstation } = await container.resolve(WorkstationService).unpair(req.account, req.params.workstationId);
    return reply.status(200).send({ workstation: WorkstationPresenter.toHttp(workstation) });
  }
}
