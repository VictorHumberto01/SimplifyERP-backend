import { inject, injectable } from "tsyringe";
import { IEstablishmentContext } from "../../dtos/digital-menu.dto";
import { ITableRepository } from "../../repositories/table-repository";

@injectable()
export class ListTablesUseCase {
  constructor(@inject("tableRepository") private readonly tableRepository: ITableRepository) {}

  async execute(context: IEstablishmentContext) {
    const tables = await this.tableRepository.listByEstablishmentId(context.establishmentId);
    // Ordenação natural: "Mesa 2" antes de "Mesa 10".
    tables.sort((a, b) => a.label.localeCompare(b.label, "pt-BR", { numeric: true }));
    return { tables };
  }
}
