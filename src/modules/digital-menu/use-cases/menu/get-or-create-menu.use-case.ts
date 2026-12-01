import { inject, injectable } from "tsyringe";
import { IEstablishmentContext } from "../../dtos/digital-menu.dto";
import { Menu } from "../../entities/menu";
import { IMenuRepository } from "../../repositories/menu-repository";

/** Todo estabelecimento tem exatamente um cardápio, criado vazio no primeiro acesso. */
@injectable()
export class GetOrCreateMenuUseCase {
  constructor(@inject("menuRepository") private readonly menuRepository: IMenuRepository) {}

  async execute(context: IEstablishmentContext): Promise<{ menu: Menu }> {
    const existing = await this.menuRepository.getByEstablishmentId(context.establishmentId);
    if (existing) return { menu: existing };

    const menu = Menu.create({ tenantId: context.tenantId, establishmentId: context.establishmentId });
    await this.menuRepository.save(menu);
    return { menu };
  }
}
