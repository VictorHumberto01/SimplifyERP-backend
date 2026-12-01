import { Tab, TabStatus } from "../entities/tab";
import { ITabRepository } from "../repositories/tab-repository";

export class InMemoryTabRepository implements ITabRepository {
  items: Tab[] = [];
  private counters = new Map<string, number>();

  async getById(id: string) {
    return this.items.find((tab) => tab.id === id) ?? null;
  }
  async listOpen(establishmentId: string) {
    return this.items.filter((tab) => tab.establishmentId === establishmentId && tab.status === TabStatus.OPEN);
  }
  async listByBusinessDate(establishmentId: string, businessDate: string, status?: TabStatus) {
    return this.items.filter(
      (tab) => tab.establishmentId === establishmentId && tab.businessDate === businessDate && (!status || tab.status === status),
    );
  }
  async findOpenByTable(establishmentId: string, tableId: string) {
    return (await this.listOpen(establishmentId)).find((tab) => tab.tableId === tableId) ?? null;
  }
  async nextNumber(establishmentId: string, businessDate: string) {
    const key = `${establishmentId}:${businessDate}`;
    const next = (this.counters.get(key) ?? 0) + 1;
    this.counters.set(key, next);
    return next;
  }
  async save(tab: Tab) {
    const index = this.items.findIndex((item) => item.id === tab.id);
    if (index === -1) this.items.push(tab);
    else this.items[index] = tab;
    return tab;
  }
}
