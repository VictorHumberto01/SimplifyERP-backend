import { Table } from "../entities/table";

export interface ITableRepository {
  listByEstablishmentId(establishmentId: string): Promise<Table[]>;
  getById(id: string): Promise<Table | null>;
  getByQrCodeToken(token: string): Promise<Table | null>;
  getByLabel(establishmentId: string, label: string): Promise<Table | null>;
  save(table: Table): Promise<Table>;
}
