import { BadRequestError } from "@/core/errors/bad-request.error";
import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { ModuleKey } from "@prisma/client";
import { FastifyRequest } from "fastify";
import { container } from "tsyringe";

/**
 * Bloqueia rotas de um módulo de negócio quando ele está desligado para o tenant
 * de quem chama. Deve vir depois de `authenticate` (precisa de `req.account`).
 *
 * Rotas públicas (sem conta, ex. cardápio via QR Code) checam o módulo no
 * próprio service, a partir do tenant da mesa.
 */
export const requireModule = (module: ModuleKey) => async (req: FastifyRequest) => {
  const tenantId = req.account?.tenantId;
  if (!tenantId) {
    throw new BadRequestError("Esta conta não está associada a um estabelecimento.");
  }

  await container.resolve(CoreGateway).assertModuleAccess(
    { accountId: req.account.id, tenantId, role: req.account.role.value, workstationId: req.workstationId },
    module,
  );
};
