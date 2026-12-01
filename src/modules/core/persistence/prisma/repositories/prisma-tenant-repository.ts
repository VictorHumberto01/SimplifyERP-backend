import { PrismaDatabaseSingleton } from "@/infra/database/prisma";
import { Prisma } from "@prisma/client";
import { inject, injectable } from "tsyringe";
import { Tenant } from "@/modules/core/entities/tenant";
import { ITenantRepository, ITenantSummary } from "@/modules/core/repositories/tenant-repository";
import { PrismaTenantMapper } from "@/modules/core/persistence/prisma/mappers/prisma-tenant-mapper";

@injectable()
export class PrismaTenantRepository implements ITenantRepository {
  private prisma = PrismaDatabaseSingleton.getInstance();

  constructor(
    @inject(PrismaTenantMapper)
    private readonly prismaTenantMapper: PrismaTenantMapper,
  ) {}

  async save(tenant: Tenant, tx?: unknown): Promise<Tenant> {
    const client = (tx as Prisma.TransactionClient | undefined) ?? this.prisma;
    const persistenceData = this.prismaTenantMapper.toPersistence(tenant);

    const record = await client.tenant.upsert({
      where: { id: tenant.id },
      update: persistenceData,
      create: persistenceData,
    });

    return this.prismaTenantMapper.toDomain(record);
  }

  async getById(id: string): Promise<Tenant | null> {
    const record = await this.prisma.tenant.findUnique({ where: { id, deletedAt: null } });
    return record ? this.prismaTenantMapper.toDomain(record) : null;
  }

  async getByOwnerId(ownerId: string): Promise<Tenant | null> {
    const record = await this.prisma.tenant.findUnique({ where: { ownerId } });
    return record ? this.prismaTenantMapper.toDomain(record) : null;
  }

  async listSummaries(search?: string): Promise<ITenantSummary[]> {
    const term = search?.trim();
    const records = await this.prisma.tenant.findMany({
      where: {
        deletedAt: null,
        ...(term
          ? {
              OR: [
                { name: { contains: term, mode: "insensitive" } },
                { owner: { email: { contains: term, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        enabledModules: { select: { module: true, allowed: true, enabled: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return records.map((record) => ({
      id: record.id,
      name: record.name,
      createdAt: record.createdAt,
      owner: record.owner,
      modules: record.enabledModules,
    }));
  }
}
