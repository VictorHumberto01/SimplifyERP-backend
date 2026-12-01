import { DomainEvents } from "@/core/events/domain-events";
import { logger } from "@/core/logger";
import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { OrderPlaced } from "@/modules/digital-menu/events/order-placed.event";
import { ModuleKey } from "@prisma/client";
import { container } from "tsyringe";
import { PosService } from "../services/pos-service";
import { IntakeOrderUseCase } from "../use-cases/intake-order.use-case";

/**
 * Integração Cardápio Digital → PDV por domain event: todo pedido da mesa entra
 * na comanda da mesa, se o restaurante usa o PDV. Os módulos não se conhecem
 * além do evento (contrato).
 */
export async function handleOrderPlaced(event: OrderPlaced) {
  const coreGateway = container.resolve(CoreGateway);
  if (!(await coreGateway.isModuleEnabled(event.tenantId, ModuleKey.POS))) return;

  // Venda da mesa nasce compartilhada: qualquer caixa pode recebê-la (quem receber vira o dono).
  const context = { tenantId: event.tenantId, establishmentId: event.establishmentId, workstationId: null };
  const { tab } = await container.resolve(IntakeOrderUseCase).execute(context, {
    orderId: event.orderId,
    dailyNumber: event.dailyNumber,
    tableId: event.tableId,
    tableLabel: event.tableLabel,
    items: event.items,
  });
  await container.resolve(PosService).notify(event.establishmentId, tab.id);
}

export function setupPosOrderIntake() {
  DomainEvents.register((event) => {
    handleOrderPlaced(event as OrderPlaced).catch((error) =>
      logger.error({ error, orderId: (event as OrderPlaced).orderId }, "pos.order_intake.failed"),
    );
  }, OrderPlaced.name);
}
