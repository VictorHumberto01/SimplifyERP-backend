import { PrismaDatabaseSingleton } from "@/infra/database/prisma";
import { injectable } from "tsyringe";
import { KitchenSettings } from "@/modules/digital-menu/entities/kitchen-settings";
import { IKitchenSettingsRepository } from "@/modules/digital-menu/repositories/kitchen-settings-repository";

@injectable()
export class PrismaKitchenSettingsRepository implements IKitchenSettingsRepository {
  private prisma = PrismaDatabaseSingleton.getInstance();

  async getByEstablishmentId(establishmentId: string): Promise<KitchenSettings | null> {
    const record = await this.prisma.kitchenSettings.findUnique({ where: { establishmentId } });
    return record ? KitchenSettings.restore(record) : null;
  }

  async save(settings: KitchenSettings): Promise<KitchenSettings> {
    const data = {
      establishmentId: settings.establishmentId,
      tenantId: settings.tenantId,
      warningAfterMinutes: settings.warningAfterMinutes,
      lateAfterMinutes: settings.lateAfterMinutes,
    };
    await this.prisma.kitchenSettings.upsert({
      where: { establishmentId: settings.establishmentId },
      update: data,
      create: data,
    });
    return settings;
  }
}
