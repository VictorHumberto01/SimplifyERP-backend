import { Workstation } from "@/modules/core/entities/workstation";
import { IWorkstationRepository } from "@/modules/core/repositories/workstation-repository";

export class InMemoryWorkstationRepository implements IWorkstationRepository {
  items: Workstation[] = [];

  private active() {
    return this.items.filter((item) => !item.deletedAt);
  }

  async listByTenantId(tenantId: string) {
    return this.active().filter((item) => item.tenantId === tenantId);
  }

  async getById(id: string) {
    return this.active().find((item) => item.id === id) ?? null;
  }

  async getByName(tenantId: string, name: string) {
    return (
      this.active().find((item) => item.tenantId === tenantId && item.name.toLowerCase() === name.toLowerCase()) ?? null
    );
  }

  async getByPairingCodeHash(codeHash: string) {
    return this.active().find((item) => item.pairingCodeHash === codeHash) ?? null;
  }

  async getByDeviceTokenHash(tokenHash: string) {
    return this.active().find((item) => item.deviceTokenHash === tokenHash) ?? null;
  }

  async save(workstation: Workstation) {
    const index = this.items.findIndex((item) => item.id === workstation.id);
    if (index === -1) this.items.push(workstation);
    else this.items[index] = workstation;
    return workstation;
  }

  async touchLastSeen(id: string) {
    this.items.find((item) => item.id === id)?.markSeen();
  }
}
