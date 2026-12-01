import { ResourceNotFoundError } from "@/core/errors/resource-not-found-error";
import { inject, injectable } from "tsyringe";
import { IPosContext } from "../dtos/pos.dto";
import { ITabRepository } from "../repositories/tab-repository";

@injectable()
export class GetTabUseCase {
  constructor(@inject("tabRepository") private readonly tabRepository: ITabRepository) {}

  async execute(context: IPosContext, tabId: string) {
    const tab = await this.tabRepository.getById(tabId);
    // Venda de outro caixa responde 404: um terminal não enxerga o movimento do outro.
    if (!tab || tab.establishmentId !== context.establishmentId || !tab.isVisibleTo(context.workstationId)) {
      throw new ResourceNotFoundError("Venda não encontrada.");
    }
    return { tab };
  }
}
