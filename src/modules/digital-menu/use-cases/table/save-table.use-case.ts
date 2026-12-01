import { DuplicateResourceError } from "@/core/errors/duplicate-resource-error";
import { inject, injectable } from "tsyringe";
import { IEstablishmentContext, ITableDto } from "../../dtos/digital-menu.dto";
import { Table } from "../../entities/table";
import { ITableRepository } from "../../repositories/table-repository";
import { GetTableUseCase } from "./get-table.use-case";

const MAX_TABLES = 300;

/** Cria uma mesa nova ou renomeia uma existente, sem permitir nome repetido. */
@injectable()
export class SaveTableUseCase {
  constructor(
    @inject("tableRepository") private readonly tableRepository: ITableRepository,
    @inject(GetTableUseCase) private readonly getTable: GetTableUseCase,
  ) {}

  private async assertLabelIsFree(context: IEstablishmentContext, label: string, ignoreId?: string) {
    const existing = await this.tableRepository.getByLabel(context.establishmentId, label.trim());
    if (existing && existing.id !== ignoreId) {
      throw new DuplicateResourceError(`Já existe uma mesa chamada "${existing.label}".`);
    }
  }

  async create(context: IEstablishmentContext, { label }: ITableDto) {
    const tables = await this.tableRepository.listByEstablishmentId(context.establishmentId);
    if (tables.length >= MAX_TABLES) {
      throw new DuplicateResourceError(`O limite é de ${MAX_TABLES} mesas por estabelecimento.`);
    }

    await this.assertLabelIsFree(context, label);
    const table = Table.create({ tenantId: context.tenantId, establishmentId: context.establishmentId, label });
    await this.tableRepository.save(table);
    return { table };
  }

  async rename(context: IEstablishmentContext, tableId: string, { label }: ITableDto) {
    const { table } = await this.getTable.execute(context, tableId);
    await this.assertLabelIsFree(context, label, table.id);
    table.rename(label);
    await this.tableRepository.save(table);
    return { table };
  }
}
