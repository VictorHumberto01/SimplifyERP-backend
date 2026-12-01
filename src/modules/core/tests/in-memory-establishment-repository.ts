import { Establishment } from "@/modules/core/entities/establishment";
import { IEstablishmentRepository } from "@/modules/core/repositories/establishment-repository";

export class InMemoryEstablishmentRepository implements IEstablishmentRepository {
  items: Establishment[] = [];

  async save(establishment: Establishment): Promise<Establishment> {
    const index = this.items.findIndex((item) => item.id === establishment.id);
    if (index === -1) this.items.push(establishment);
    else this.items[index] = establishment;
    return establishment;
  }

  async listByTenantId(tenantId: string): Promise<Establishment[]> {
    return this.items.filter((item) => item.tenantId === tenantId && !item.deletedAt);
  }

  async getById(id: string): Promise<Establishment | null> {
    return this.items.find((item) => item.id === id && !item.deletedAt) ?? null;
  }
}
