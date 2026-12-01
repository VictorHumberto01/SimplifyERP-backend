import { inject, injectable } from "tsyringe";
import { ICreateMenuItemDto, IEstablishmentContext } from "../../dtos/digital-menu.dto";
import { IMenuRepository } from "../../repositories/menu-repository";
import { GetOrCreateMenuUseCase } from "./get-or-create-menu.use-case";

@injectable()
export class AddMenuItemUseCase {
  constructor(
    @inject("menuRepository") private readonly menuRepository: IMenuRepository,
    @inject(GetOrCreateMenuUseCase) private readonly getOrCreateMenu: GetOrCreateMenuUseCase,
  ) {}

  async execute(context: IEstablishmentContext, data: ICreateMenuItemDto) {
    const { menu } = await this.getOrCreateMenu.execute(context);
    const item = menu.addItem(data);
    await this.menuRepository.save(menu);
    return { menu, item };
  }
}
