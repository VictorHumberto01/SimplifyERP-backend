import { KitchenSettings } from "@/modules/digital-menu/entities/kitchen-settings";

export class KitchenSettingsPresenter {
  static toHttp(settings: KitchenSettings) {
    return {
      warningAfterMinutes: settings.warningAfterMinutes,
      lateAfterMinutes: settings.lateAfterMinutes,
    };
  }
}
