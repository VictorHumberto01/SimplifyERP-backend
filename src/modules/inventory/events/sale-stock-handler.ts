import { DomainEvents } from "@/core/events/domain-events";
import { logger } from "@/core/logger";
import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { TabClosed } from "@/modules/pos/events/tab-closed.event";
import { ModuleKey } from "@prisma/client";
import { container } from "tsyringe";
import { StockMovementUseCase } from "../use-cases/stock-movement.use-case";

/** Integração PDV → Estoque por domain event: venda finalizada baixa os produtos vendidos. */
export async function handleTabClosed(event: TabClosed) {
  const products = event.items.filter((item) => item.productId);
  if (products.length === 0) return;
  if (!(await container.resolve(CoreGateway).isModuleEnabled(event.tenantId, ModuleKey.INVENTORY))) return;

  await container.resolve(StockMovementUseCase).consumeForSale(
    { tenantId: event.tenantId, establishmentId: event.establishmentId },
    event.tabId,
    products.map((item) => ({ productId: item.productId!, quantity: item.quantity, unitPriceCents: item.unitPriceCents })),
  );
}

export function setupSaleStockHandler() {
  DomainEvents.register((event) => {
    handleTabClosed(event as TabClosed).catch((error) =>
      logger.error({ error, tabId: (event as TabClosed).tabId }, "inventory.sale_stock.failed"),
    );
  }, TabClosed.name);
}
