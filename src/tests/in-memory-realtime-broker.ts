import { IRealtimeBroker, RealtimeListener } from "@/core/realtime/realtime-broker";

export class InMemoryRealtimeBroker implements IRealtimeBroker {
  published: { channel: string; payload: unknown }[] = [];
  private listeners = new Map<string, Set<RealtimeListener>>();

  async publish(channel: string, payload: unknown): Promise<void> {
    this.published.push({ channel, payload });
    this.listeners.get(channel)?.forEach((listener) => listener(payload));
  }

  async subscribe(channel: string, listener: RealtimeListener) {
    const set = this.listeners.get(channel) ?? new Set();
    set.add(listener);
    this.listeners.set(channel, set);
    return async () => {
      set.delete(listener);
    };
  }
}
