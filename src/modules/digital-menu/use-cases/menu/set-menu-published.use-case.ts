import { DomainEvents } from "@/core/events/domain-events";
import { inject, injectable } from "tsyringe";
import { IEstablishmentContext } from "../../dtos/digital-menu.dto";
import { IMenuRepository } from "../../repositories/menu-repository";
import { GetOrCreateMenuUseCase } from "./get-or-create-menu.use-case";

@injectable()
export class SetMenuPublishedUseCase {
  constructor(
    @inject("menuRepository") private readonly menuRepository: IMenuRepository,
    @inject(GetOrCreateMenuUseCase) private readonly getOrCreateMenu: GetOrCreateMenuUseCase,
  ) {}

  async execute(context: IEstablishmentContext, published: boolean) {
    const { menu } = await this.getOrCreateMenu.execute(context);

    if (published) menu.publish();
    else menu.unpublish();

    await this.menuRepository.save(menu);
    DomainEvents.dispatchEventsForAggregate(menu.id);
    return { menu };
  }
}
