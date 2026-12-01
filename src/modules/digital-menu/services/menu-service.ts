import { IRequester } from "@/modules/core/contracts/requester";
import { inject, injectable } from "tsyringe";
import { ICreateMenuItemDto, IUpdateMenuItemDto } from "../dtos/digital-menu.dto";
import { AddMenuItemUseCase } from "../use-cases/menu/add-menu-item.use-case";
import { GetOrCreateMenuUseCase } from "../use-cases/menu/get-or-create-menu.use-case";
import { RemoveMenuItemUseCase } from "../use-cases/menu/remove-menu-item.use-case";
import { SetMenuPublishedUseCase } from "../use-cases/menu/set-menu-published.use-case";
import { UpdateMenuItemUseCase } from "../use-cases/menu/update-menu-item.use-case";
import { EstablishmentContextService } from "./establishment-context-service";

@injectable()
export class MenuService {
  constructor(
    @inject(EstablishmentContextService) private readonly context: EstablishmentContextService,
    @inject(GetOrCreateMenuUseCase) private readonly getOrCreateMenu: GetOrCreateMenuUseCase,
    @inject(AddMenuItemUseCase) private readonly addMenuItem: AddMenuItemUseCase,
    @inject(UpdateMenuItemUseCase) private readonly updateMenuItem: UpdateMenuItemUseCase,
    @inject(RemoveMenuItemUseCase) private readonly removeMenuItem: RemoveMenuItemUseCase,
    @inject(SetMenuPublishedUseCase) private readonly setMenuPublished: SetMenuPublishedUseCase,
  ) {}

  async get(requester: IRequester) {
    return this.getOrCreateMenu.execute(await this.context.resolve(requester));
  }

  async addItem(requester: IRequester, data: ICreateMenuItemDto) {
    return this.addMenuItem.execute(await this.context.resolveAsManager(requester), data);
  }

  async updateItem(requester: IRequester, itemId: string, changes: IUpdateMenuItemDto) {
    return this.updateMenuItem.execute(await this.context.resolveAsManager(requester), itemId, changes);
  }

  async removeItem(requester: IRequester, itemId: string) {
    return this.removeMenuItem.execute(await this.context.resolveAsManager(requester), itemId);
  }

  async setPublished(requester: IRequester, published: boolean) {
    return this.setMenuPublished.execute(await this.context.resolveAsManager(requester), published);
  }
}
