import { PrismaDatabaseSingleton } from "@/infra/database/prisma";
import { Prisma } from "@prisma/client";
import { injectable } from "tsyringe";
import { Workstation } from "@/modules/core/entities/workstation";
import { IWorkstationRepository } from "@/modules/core/repositories/workstation-repository";

const include = { operators: { select: { accountId: true } } } satisfies Prisma.WorkstationInclude;
type WorkstationRecord = Prisma.WorkstationGetPayload<{ include: typeof include }>;

function toDomain(record: WorkstationRecord): Workstation {
  return Workstation.create(
    {
      tenantId: record.tenantId,
      name: record.name,
      modules: record.modules,
      operatorIds: record.operators.map((o) => o.accountId),
      pairingCodeHash: record.pairingCodeHash,
      pairingCodeExpiresAt: record.pairingCodeExpiresAt,
      deviceTokenHash: record.deviceTokenHash,
      pairedAt: record.pairedAt,
      lastSeenAt: record.lastSeenAt,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      deletedAt: record.deletedAt,
    },
    record.id,
  );
}

@injectable()
export class PrismaWorkstationRepository implements IWorkstationRepository {
  private prisma = PrismaDatabaseSingleton.getInstance();

  private async findOne(where: Prisma.WorkstationWhereInput) {
    const record = await this.prisma.workstation.findFirst({ where: { ...where, deletedAt: null }, include });
    return record ? toDomain(record) : null;
  }

  async listByTenantId(tenantId: string): Promise<Workstation[]> {
    const records = await this.prisma.workstation.findMany({
      where: { tenantId, deletedAt: null },
      include,
      orderBy: { createdAt: "asc" },
    });
    return records.map(toDomain);
  }

  getById(id: string) {
    return this.findOne({ id });
  }

  getByName(tenantId: string, name: string) {
    return this.findOne({ tenantId, name: { equals: name, mode: "insensitive" } });
  }

  getByPairingCodeHash(pairingCodeHash: string) {
    return this.findOne({ pairingCodeHash });
  }

  getByDeviceTokenHash(deviceTokenHash: string) {
    return this.findOne({ deviceTokenHash });
  }

  async save(workstation: Workstation): Promise<Workstation> {
    const data = {
      tenantId: workstation.tenantId,
      name: workstation.name,
      modules: workstation.modules,
      pairingCodeHash: workstation.pairingCodeHash,
      pairingCodeExpiresAt: workstation.pairingCodeExpiresAt,
      deviceTokenHash: workstation.deviceTokenHash,
      pairedAt: workstation.pairedAt,
      lastSeenAt: workstation.lastSeenAt,
      createdAt: workstation.createdAt,
      updatedAt: workstation.updatedAt,
      deletedAt: workstation.deletedAt,
    };

    await this.prisma.$transaction(async (tx) => {
      await tx.workstation.upsert({ where: { id: workstation.id }, update: data, create: { id: workstation.id, ...data } });
      await tx.workstationOperator.deleteMany({
        where: { workstationId: workstation.id, accountId: { notIn: workstation.operatorIds } },
      });
      if (workstation.operatorIds.length > 0) {
        await tx.workstationOperator.createMany({
          data: workstation.operatorIds.map((accountId) => ({ workstationId: workstation.id, accountId })),
          skipDuplicates: true,
        });
      }
    });

    return workstation;
  }

  async touchLastSeen(id: string): Promise<void> {
    await this.prisma.workstation.update({ where: { id }, data: { lastSeenAt: new Date() } });
  }
}
