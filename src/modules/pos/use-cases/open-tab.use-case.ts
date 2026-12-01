import { BadRequestError } from "@/core/errors/bad-request.error";
import { toBusinessDate } from "@/core/utils/business-date";
import { inject, injectable } from "tsyringe";
import { IPosContext } from "../dtos/pos.dto";
import { Tab } from "../entities/tab";
import { ITabRepository } from "../repositories/tab-repository";

const MAX_OPEN_TABS = 300;

@injectable()
export class OpenTabUseCase {
  constructor(@inject("tabRepository") private readonly tabRepository: ITabRepository) {}

  async execute(context: IPosContext, data: { label?: string | null; tableId?: string | null; openedById?: string | null }) {
    const open = await this.tabRepository.listOpen(context.establishmentId);
    if (open.length >= MAX_OPEN_TABS) {
      throw new BadRequestError(`Limite de ${MAX_OPEN_TABS} vendas abertas atingido.`);
    }

    const businessDate = toBusinessDate();
    const number = await this.tabRepository.nextNumber(context.establishmentId, businessDate);
    const tab = Tab.open({ ...context, businessDate, number, ...data });
    await this.tabRepository.save(tab);
    return { tab };
  }
}
