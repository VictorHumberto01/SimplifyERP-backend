import { ModuleKey } from "@prisma/client";
import { Tenant } from "../entities/tenant";

/** Visão de leitura para a equipe da Simplify (lista de clientes). */
export interface ITenantSummary {
  id: string;
  name: string;
  createdAt: Date;
  owner: { id: string; name: string; email: string };
  modules: { module: ModuleKey; allowed: boolean; enabled: boolean }[];
}

export interface ITenantRepository {
  save(tenant: Tenant, tx?: unknown): Promise<Tenant>;
  getById(id: string): Promise<Tenant | null>;
  getByOwnerId(ownerId: string): Promise<Tenant | null>;
  listSummaries(search?: string): Promise<ITenantSummary[]>;
}
