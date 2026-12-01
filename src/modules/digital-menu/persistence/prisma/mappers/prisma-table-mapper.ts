import { IPersistenceMapper } from "@/core/types/persistence-mapper";
import { DiningTable } from "@prisma/client";
import { injectable } from "tsyringe";
import { Table } from "@/modules/digital-menu/entities/table";
import { QrCodeToken } from "@/modules/digital-menu/entities/value-objects/qr-code-token";

@injectable()
export class PrismaTableMapper implements IPersistenceMapper<Table, DiningTable> {
  toPersistence(table: Table): DiningTable {
    return {
      id: table.id,
      tenantId: table.tenantId,
      establishmentId: table.establishmentId,
      label: table.label,
      qrCodeToken: table.qrCodeToken.value,
      createdAt: table.createdAt,
      updatedAt: table.updatedAt,
      deletedAt: table.deletedAt,
    };
  }

  toDomain(record: DiningTable): Table {
    return Table.create(
      {
        tenantId: record.tenantId,
        establishmentId: record.establishmentId,
        label: record.label,
        qrCodeToken: QrCodeToken.load(record.qrCodeToken),
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        deletedAt: record.deletedAt,
      },
      record.id,
    );
  }
}
