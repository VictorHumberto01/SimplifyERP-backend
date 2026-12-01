import { OrderStatus } from "@prisma/client";

export { OrderStatus };

/** Status que aparecem no kanban da cozinha (pedidos em andamento). */
export const ACTIVE_ORDER_STATUSES: OrderStatus[] = [OrderStatus.PENDING, OrderStatus.PREPARING, OrderStatus.READY];

/**
 * Fluxo do pedido na cozinha. Permite voltar uma etapa (erro de clique é comum
 * numa tela de cozinha) e cancelar enquanto não foi entregue.
 */
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: [OrderStatus.PREPARING, OrderStatus.CANCELED],
  PREPARING: [OrderStatus.READY, OrderStatus.PENDING, OrderStatus.CANCELED],
  READY: [OrderStatus.DELIVERED, OrderStatus.PREPARING, OrderStatus.CANCELED],
  DELIVERED: [],
  CANCELED: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: "Novo",
  PREPARING: "Em preparo",
  READY: "Pronto",
  DELIVERED: "Entregue",
  CANCELED: "Cancelado",
};
