export type RealtimeListener = (payload: unknown) => void;

/**
 * Pub/sub para empurrar eventos ao vivo (ex. kanban da cozinha via SSE).
 * A implementação usa Redis, então funciona com várias instâncias da API.
 */
export interface IRealtimeBroker {
  publish(channel: string, payload: unknown): Promise<void>;
  /** Retorna a função que cancela a inscrição. */
  subscribe(channel: string, listener: RealtimeListener): Promise<() => Promise<void>>;
}
