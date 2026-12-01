import { Menu } from "../entities/menu";

export interface IMenuRepository {
  getByEstablishmentId(establishmentId: string): Promise<Menu | null>;
  /** Persiste o aggregate inteiro: itens removidos do Menu são apagados. */
  save(menu: Menu): Promise<Menu>;
}
