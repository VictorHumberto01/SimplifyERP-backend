import { FastifyReply, FastifyRequest } from "fastify";
import { container, injectable } from "tsyringe";
import { AccountPresenter } from "@/modules/core/http/presenters/account-presenter";
import { WorkstationPresenter } from "@/modules/core/http/presenters/workstation-presenter";
import { TerminalService } from "@/modules/core/services/terminal/terminal-service";

export const DEVICE_TOKEN_HEADER = "x-device-token";

function deviceToken(req: FastifyRequest): string | undefined {
  const value = req.headers[DEVICE_TOKEN_HEADER];
  return typeof value === "string" && value ? value : undefined;
}

@injectable()
export class TerminalController {
  public async pair(req: FastifyRequest<{ Body: { code: string } }>, reply: FastifyReply) {
    const { deviceToken: token, workstation, establishmentName, modules } = await container
      .resolve(TerminalService)
      .pair(req.body.code);
    return reply.status(201).send({
      deviceToken: token,
      workstation: WorkstationPresenter.toTerminal(workstation, establishmentName, modules),
    });
  }

  public async me(req: FastifyRequest, reply: FastifyReply) {
    const { workstation, establishmentName, modules } = await container.resolve(TerminalService).describe(deviceToken(req));
    return reply.status(200).send({ workstation: WorkstationPresenter.toTerminal(workstation, establishmentName, modules) });
  }

  public async session(req: FastifyRequest<{ Body: { pin: string } }>, reply: FastifyReply) {
    const { account, accessToken, refreshToken } = await container
      .resolve(TerminalService)
      .loginWithPin(deviceToken(req), req.body.pin, { userAgent: req.headers["user-agent"] ?? null, ip: req.ip });
    return reply.status(201).send({ account: AccountPresenter.toHttp(account), tokens: { accessToken, refreshToken } });
  }
}
