import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { CoreGateway } from "@/modules/core/contracts/core-gateway";
import { ModuleKey } from "@prisma/client";
import { inject, injectable } from "tsyringe";
import { IPlaceOrderDto } from "../dtos/digital-menu.dto";
import { QrCodeToken } from "../entities/value-objects/qr-code-token";
import { IMenuRepository } from "../repositories/menu-repository";
import { ITableRepository } from "../repositories/table-repository";
import { GetTableOrderUseCase } from "../use-cases/order/get-table-order.use-case";
import { PlaceOrderUseCase } from "../use-cases/order/place-order.use-case";

const UNAVAILABLE = "Este cardápio não está disponível no momento.";

/**
 * Lado do cliente na mesa (sem login). O token do QR Code identifica mesa e
 * estabelecimento; tudo que não estiver ativo responde 404 genérico.
 */
@injectable()
export class PublicMenuService {
  constructor(
    @inject(CoreGateway) private readonly coreGateway: CoreGateway,
    @inject("tableRepository") private readonly tableRepository: ITableRepository,
    @inject("menuRepository") private readonly menuRepository: IMenuRepository,
    @inject(PlaceOrderUseCase) private readonly placeOrderUseCase: PlaceOrderUseCase,
    @inject(GetTableOrderUseCase) private readonly getTableOrderUseCase: GetTableOrderUseCase,
  ) {}

  private async resolveTable(token: string) {
    const table = QrCodeToken.isValid(token) ? await this.tableRepository.getByQrCodeToken(token) : null;
    if (!table) {
      throw new ResourceNotFoundError("Mesa não encontrada. Peça ajuda ao atendente para escanear o QR Code novamente.");
    }
    if (!(await this.coreGateway.isModuleEnabled(table.tenantId, ModuleKey.DIGITAL_MENU))) {
      throw new ResourceNotFoundError(UNAVAILABLE);
    }
    return table;
  }

  private async resolvePublishedMenu(token: string) {
    const table = await this.resolveTable(token);
    const menu = await this.menuRepository.getByEstablishmentId(table.establishmentId);
    if (!menu || !menu.isPublished) {
      throw new ResourceNotFoundError(UNAVAILABLE);
    }
    return { table, menu };
  }

  async getMenu(token: string) {
    const { table, menu } = await this.resolvePublishedMenu(token);
    const establishment = await this.coreGateway.getEstablishment(table.establishmentId);
    return { table, menu, establishmentName: establishment?.name ?? "" };
  }

  async placeOrder(token: string, data: IPlaceOrderDto) {
    return this.placeOrderUseCase.execute(await this.resolvePublishedMenu(token), data);
  }

  async getOrder(token: string, orderId: string) {
    return this.getTableOrderUseCase.execute(await this.resolveTable(token), orderId);
  }
}
