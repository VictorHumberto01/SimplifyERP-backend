import { KitchenSettings } from "../entities/kitchen-settings";

export interface IKitchenSettingsRepository {
  getByEstablishmentId(establishmentId: string): Promise<KitchenSettings | null>;
  save(settings: KitchenSettings): Promise<KitchenSettings>;
}
