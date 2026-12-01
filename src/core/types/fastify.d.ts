import { Account } from '@/modules/core/entities/account';

declare module 'fastify' {
  export interface FastifyRequest {
    account: Account;
    /** Estação do terminal em que o operador entrou (null fora do modo terminal). */
    workstationId: string | null;
  }
}
