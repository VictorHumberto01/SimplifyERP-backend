import { inject, injectable } from "tsyringe";
import { IEstablishmentContext } from "../../dtos/digital-menu.dto";
import { ITableRepository } from "../../repositories/table-repository";
import { GetTableUseCase } from "./get-table.use-case";

@injectable()
export class DeleteTableUseCase {
  constructor(
    @inject("tableRepository") private readonly tableRepository: ITableRepository,
    @inject(GetTableUseCase) private readonly getTable: GetTableUseCase,
  ) {}

  /** Soft delete: os pedidos antigos continuam apontando para a mesa. */
  async execute(context: IEstablishmentContext, tableId: string) {
    const { table } = await this.getTable.execute(context, tableId);
    table.softDelete();
    await this.tableRepository.save(table);
  }
}
