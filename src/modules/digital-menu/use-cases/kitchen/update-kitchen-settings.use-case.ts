import { inject, injectable } from "tsyringe";
import { IEstablishmentContext, IKitchenSettingsDto } from "../../dtos/digital-menu.dto";
import { IKitchenSettingsRepository } from "../../repositories/kitchen-settings-repository";
import { GetKitchenSettingsUseCase } from "./get-kitchen-settings.use-case";

@injectable()
export class UpdateKitchenSettingsUseCase {
  constructor(
    @inject("kitchenSettingsRepository") private readonly repository: IKitchenSettingsRepository,
    @inject(GetKitchenSettingsUseCase) private readonly getSettings: GetKitchenSettingsUseCase,
  ) {}

  async execute(context: IEstablishmentContext, data: IKitchenSettingsDto) {
    const { settings } = await this.getSettings.execute(context);
    settings.update(data.warningAfterMinutes, data.lateAfterMinutes);
    await this.repository.save(settings);
    return { settings };
  }
}
