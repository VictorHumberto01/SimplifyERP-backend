import { BadRequestError } from "@/core/errors/bad-request.error";
import { inject, injectable } from "tsyringe";
import { IEstablishmentContext, IUpdateMenuItemDto } from "../../dtos/digital-menu.dto";
import { IMenuRepository } from "../../repositories/menu-repository";
import { GetOrCreateMenuUseCase } from "./get-or-create-menu.use-case";

@injectable()
export class UpdateMenuItemUseCase {
  constructor(
    @inject("menuRepository") private readonly menuRepository: IMenuRepository,
    @inject(GetOrCreateMenuUseCase) private readonly getOrCreateMenu: GetOrCreateMenuUseCase,
  ) {}

  async execute(context: IEstablishmentContext, itemId: string, changes: IUpdateMenuItemDto) {
    const { menu } = await this.getOrCreateMenu.execute(context);
    const item = menu.updateItem(itemId, changes);

    // Cardápio publicado não pode ficar sem nada para pedir.
    if (menu.isPublished && menu.availableItems.length === 0) {
      throw new BadRequestError("O cardápio está publicado: mantenha pelo menos um item disponível ou despublique-o.");
    }

    await this.menuRepository.save(menu);
    return { menu, item };
  }
}
