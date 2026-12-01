import { Table } from "@/modules/digital-menu/entities/table";

export class TablePresenter {
  static toHttp(table: Table) {
    return {
      id: table.id,
      label: table.label,
      qrCodeToken: table.qrCodeToken.value,
      createdAt: table.createdAt,
    };
  }
}
