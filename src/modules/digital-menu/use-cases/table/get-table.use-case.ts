import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { inject, injectable } from "tsyringe";
import { IEstablishmentContext } from "../../dtos/digital-menu.dto";
import { ITableRepository } from "../../repositories/table-repository";

@injectable()
export class GetTableUseCase {
  constructor(@inject("tableRepository") private readonly tableRepository: ITableRepository) {}

  async execute(context: IEstablishmentContext, tableId: string) {
    const table = await this.tableRepository.getById(tableId);
    if (!table || table.establishmentId !== context.establishmentId) {
      throw new ResourceNotFoundError("Mesa não encontrada.");
    }
    return { table };
  }
}
