import { Tab, TabStatus } from "../entities/tab";

export interface ITabRepository {
  getById(id: string): Promise<Tab | null>;
  listOpen(establishmentId: string): Promise<Tab[]>;
  listByBusinessDate(establishmentId: string, businessDate: string, status?: TabStatus): Promise<Tab[]>;
  findOpenByTable(establishmentId: string, tableId: string): Promise<Tab | null>;
  /** Próximo número do dia (incremento atômico). */
  nextNumber(establishmentId: string, businessDate: string): Promise<number>;
  /** Persiste a comanda inteira (itens e pagamentos removidos são apagados). */
  save(tab: Tab): Promise<Tab>;
}
