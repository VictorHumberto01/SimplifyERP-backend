import { BadRequestError } from "@/core/errors/bad-request.error";
import { ForbiddenError } from "@/core/errors/forbidden-error";
import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { IRequester } from "@/modules/core/contracts/requester";
import { inject, injectable } from "tsyringe";
import { IEstablishmentContext } from "../dtos/digital-menu.dto";

/** Traduz "quem está chamando" no estabelecimento em que ele opera. */
@injectable()
export class EstablishmentContextService {
  constructor(@inject(CoreGateway) private readonly coreGateway: CoreGateway) {}

  async resolve(requester: IRequester): Promise<IEstablishmentContext> {
    if (!requester.tenantId) {
      throw new BadRequestError("Esta conta não está associada a um estabelecimento.");
    }

    const establishment = await this.coreGateway.getPrimaryEstablishment(requester.tenantId);
    if (!establishment) {
      throw new ResourceNotFoundError("Estabelecimento não encontrado.");
    }

    return { tenantId: requester.tenantId, establishmentId: establishment.id };
  }

  /** Cardápio, mesas e alertas da cozinha são configuração: só o dono altera. */
  async resolveAsManager(requester: IRequester): Promise<IEstablishmentContext> {
    if (!requester.canManageEstablishment) {
      throw new ForbiddenError("Só o dono do estabelecimento pode alterar essa configuração.");
    }
    return this.resolve(requester);
  }
}
