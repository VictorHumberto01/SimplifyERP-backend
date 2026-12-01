import { inject, injectable } from "tsyringe";
import { IMenuRepository } from "../repositories/menu-repository";

export interface ICatalogItem {
  id: string;
  name: string;
  category: string | null;
  priceCents: number;
  available: boolean;
}

/**
 * Contrato público do Cardápio Digital para outros módulos: os itens do cardápio
 * como catálogo de produtos (o PDV usa para lançar itens no caixa). Devolve DTOs
 * simples, nunca as entidades do módulo.
 */
@injectable()
export class MenuCatalogGateway {
  constructor(@inject("menuRepository") private readonly menuRepository: IMenuRepository) {}

  async listItems(establishmentId: string): Promise<ICatalogItem[]> {
    const menu = await this.menuRepository.getByEstablishmentId(establishmentId);
    return (menu?.items ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      priceCents: item.price.cents,
      available: item.available,
    }));
  }

  async getItem(establishmentId: string, itemId: string): Promise<ICatalogItem | null> {
    return (await this.listItems(establishmentId)).find((item) => item.id === itemId) ?? null;
  }
}
