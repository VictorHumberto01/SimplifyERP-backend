import { DomainEvents } from "@/core/events/domain-events";
import { logger } from "@/core/logger";
import { IRealtimeBroker } from "@/core/realtime/realtime-broker";
import { container } from "tsyringe";
import { OrderPlaced } from "./order-placed.event";
import { OrderStatusChanged } from "./order-status-changed.event";

export type KitchenRealtimeEvent =
  | { type: "order.placed"; orderId: string; dailyNumber: number }
  | { type: "order.status_changed"; orderId: string; status: string; previousStatus: string };

export function kitchenChannel(establishmentId: string) {
  return `kitchen:${establishmentId}`;
}

/**
 * Repassa eventos de pedido para o canal realtime da cozinha. O kanban usa o
 * aviso para recarregar e tocar o som de "pedido novo"; os dados em si vêm
 * sempre do GET (fonte da verdade), então perder um aviso não corrompe nada.
 */
export function setupKitchenRealtimeHandler() {
  const publish = (establishmentId: string, event: KitchenRealtimeEvent) => {
    const broker = container.resolve<IRealtimeBroker>("realtimeBroker");
    broker.publish(kitchenChannel(establishmentId), event).catch((error) => {
      logger.warn({ error, establishmentId }, "kitchen.realtime.publish_failed");
    });
  };

  DomainEvents.register((event) => {
    const { orderId, establishmentId, dailyNumber } = event as OrderPlaced;
    publish(establishmentId, { type: "order.placed", orderId, dailyNumber });
  }, OrderPlaced.name);

  DomainEvents.register((event) => {
    const { orderId, establishmentId, status, previousStatus } = event as OrderStatusChanged;
    publish(establishmentId, { type: "order.status_changed", orderId, status, previousStatus });
  }, OrderStatusChanged.name);
}
