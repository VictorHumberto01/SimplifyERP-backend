import { IRequester } from "@/modules/core/contracts/requester";
import { inject, injectable } from "tsyringe";
import { ITableDto } from "../dtos/digital-menu.dto";
import { DeleteTableUseCase } from "../use-cases/table/delete-table.use-case";
import { ListTablesUseCase } from "../use-cases/table/list-tables.use-case";
import { RegenerateTableQrCodeUseCase } from "../use-cases/table/regenerate-table-qr-code.use-case";
import { SaveTableUseCase } from "../use-cases/table/save-table.use-case";
import { EstablishmentContextService } from "./establishment-context-service";

@injectable()
export class TableService {
  constructor(
    @inject(EstablishmentContextService) private readonly context: EstablishmentContextService,
    @inject(ListTablesUseCase) private readonly listTables: ListTablesUseCase,
    @inject(SaveTableUseCase) private readonly saveTable: SaveTableUseCase,
    @inject(DeleteTableUseCase) private readonly deleteTable: DeleteTableUseCase,
    @inject(RegenerateTableQrCodeUseCase) private readonly regenerateQrCode: RegenerateTableQrCodeUseCase,
  ) {}

  async list(requester: IRequester) {
    return this.listTables.execute(await this.context.resolve(requester));
  }

  async create(requester: IRequester, data: ITableDto) {
    return this.saveTable.create(await this.context.resolveAsManager(requester), data);
  }

  async rename(requester: IRequester, tableId: string, data: ITableDto) {
    return this.saveTable.rename(await this.context.resolveAsManager(requester), tableId, data);
  }

  async delete(requester: IRequester, tableId: string) {
    return this.deleteTable.execute(await this.context.resolveAsManager(requester), tableId);
  }

  async regenerate(requester: IRequester, tableId: string) {
    return this.regenerateQrCode.execute(await this.context.resolveAsManager(requester), tableId);
  }
}
