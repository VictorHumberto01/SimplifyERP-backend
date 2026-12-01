import { logger } from "@/core/logger";
import { IRealtimeBroker, RealtimeListener } from "@/core/realtime/realtime-broker";
import env from "@/infra/env";
import { Redis } from "ioredis";

function createConnection() {
  return new Redis({
    host: env.redis.host,
    port: env.redis.port,
    password: env.redis.password || undefined,
    lazyConnect: true,
    maxRetriesPerRequest: null,
  });
}

/**
 * Uma conexão para publicar e uma para assinar (no Redis, uma conexão em modo
 * subscribe não pode mais publicar). Os listeners locais ficam num Map e cada
 * canal só é assinado no Redis enquanto tiver alguém ouvindo.
 */
export class RedisRealtimeBroker implements IRealtimeBroker {
  private publisher: Redis | null = null;
  private subscriber: Redis | null = null;
  private listeners = new Map<string, Set<RealtimeListener>>();

  private getPublisher() {
    this.publisher ??= createConnection();
    return this.publisher;
  }

  private getSubscriber() {
    if (!this.subscriber) {
      this.subscriber = createConnection();
      this.subscriber.on("message", (channel: string, message: string) => {
        const channelListeners = this.listeners.get(channel);
        if (!channelListeners) return;

        let payload: unknown;
        try {
          payload = JSON.parse(message);
        } catch {
          return;
        }
        channelListeners.forEach((listener) => listener(payload));
      });
      this.subscriber.on("error", (error) => logger.warn({ error }, "realtime.subscriber.error"));
    }
    return this.subscriber;
  }

  async publish(channel: string, payload: unknown): Promise<void> {
    await this.getPublisher().publish(channel, JSON.stringify(payload));
  }

  async subscribe(channel: string, listener: RealtimeListener): Promise<() => Promise<void>> {
    let channelListeners = this.listeners.get(channel);
    if (!channelListeners) {
      channelListeners = new Set();
      this.listeners.set(channel, channelListeners);
      await this.getSubscriber().subscribe(channel);
    }
    channelListeners.add(listener);

    return async () => {
      const current = this.listeners.get(channel);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        this.listeners.delete(channel);
        await this.getSubscriber().unsubscribe(channel);
      }
    };
  }
}
