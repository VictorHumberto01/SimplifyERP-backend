import { inject, injectable } from "tsyringe";
import { IEstablishmentContext } from "../../dtos/digital-menu.dto";
import { KitchenSettings } from "../../entities/kitchen-settings";
import { IKitchenSettingsRepository } from "../../repositories/kitchen-settings-repository";

@injectable()
export class GetKitchenSettingsUseCase {
  constructor(
    @inject("kitchenSettingsRepository") private readonly repository: IKitchenSettingsRepository,
  ) {}

  async execute(context: IEstablishmentContext) {
    const settings =
      (await this.repository.getByEstablishmentId(context.establishmentId)) ??
      KitchenSettings.defaults(context.establishmentId, context.tenantId);
    return { settings };
  }
}
