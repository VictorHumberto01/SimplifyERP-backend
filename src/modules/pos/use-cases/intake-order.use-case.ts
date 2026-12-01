import { inject, injectable } from "tsyringe";
import { IPosContext } from "../dtos/pos.dto";
import { ITabRepository } from "../repositories/tab-repository";
import { OpenTabUseCase } from "./open-tab.use-case";

export interface IIncomingOrder {
  orderId: string;
  dailyNumber: number;
  tableId: string;
  tableLabel: string;
  items: { menuItemId: string; name: string; unitPriceCents: number; quantity: number; notes: string | null }[];
}

/**
 * Pedido feito na mesa (Cardápio Digital) cai na comanda daquela mesa: usa a
 * comanda aberta da mesa ou abre uma nova — sem passo manual no caixa.
 */
@injectable()
export class IntakeOrderUseCase {
  constructor(
    @inject("tabRepository") private readonly tabRepository: ITabRepository,
    @inject(OpenTabUseCase) private readonly openTab: OpenTabUseCase,
  ) {}

  async execute(context: IPosContext, order: IIncomingOrder) {
    const tab =
      (await this.tabRepository.findOpenByTable(context.establishmentId, order.tableId)) ??
      (await this.openTab.execute(context, { label: order.tableLabel, tableId: order.tableId })).tab;

    // Pedido já lançado (evento repetido): não duplica itens.
    if (tab.items.some((item) => item.orderId === order.orderId)) return { tab };

    for (const item of order.items) {
      tab.addItem({
        menuItemId: item.menuItemId,
        name: item.name,
        unitPriceCents: item.unitPriceCents,
        quantity: item.quantity,
        notes: item.notes,
        source: "DIGITAL_MENU",
        orderId: order.orderId,
        orderNumber: order.dailyNumber,
      });
    }
    await this.tabRepository.save(tab);
    return { tab };
  }
}
