import { PrismaDatabaseSingleton } from "@/infra/database/prisma";
import { inject, injectable } from "tsyringe";
import { Table } from "@/modules/digital-menu/entities/table";
import { ITableRepository } from "@/modules/digital-menu/repositories/table-repository";
import { PrismaTableMapper } from "@/modules/digital-menu/persistence/prisma/mappers/prisma-table-mapper";

@injectable()
export class PrismaTableRepository implements ITableRepository {
  private prisma = PrismaDatabaseSingleton.getInstance();

  constructor(@inject(PrismaTableMapper) private readonly mapper: PrismaTableMapper) {}

  async listByEstablishmentId(establishmentId: string): Promise<Table[]> {
    const records = await this.prisma.diningTable.findMany({
      where: { establishmentId, deletedAt: null },
      orderBy: { createdAt: "asc" },
    });
    return records.map((record) => this.mapper.toDomain(record));
  }

  async getById(id: string): Promise<Table | null> {
    const record = await this.prisma.diningTable.findFirst({ where: { id, deletedAt: null } });
    return record ? this.mapper.toDomain(record) : null;
  }

  async getByQrCodeToken(token: string): Promise<Table | null> {
    const record = await this.prisma.diningTable.findFirst({ where: { qrCodeToken: token, deletedAt: null } });
    return record ? this.mapper.toDomain(record) : null;
  }

  async getByLabel(establishmentId: string, label: string): Promise<Table | null> {
    const record = await this.prisma.diningTable.findFirst({
      where: { establishmentId, deletedAt: null, label: { equals: label, mode: "insensitive" } },
    });
    return record ? this.mapper.toDomain(record) : null;
  }

  async save(table: Table): Promise<Table> {
    const data = this.mapper.toPersistence(table);
    const record = await this.prisma.diningTable.upsert({ where: { id: table.id }, update: data, create: data });
    return this.mapper.toDomain(record);
  }
}
