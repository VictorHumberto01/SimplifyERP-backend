import { BadRequestError } from "@/core/errors/bad-request.error";
import { DiscountType } from "@prisma/client";

export { DiscountType };

/**
 * Desconto da comanda. PERCENT usa pontos-base (1000 = 10%) para não depender de
 * float; AMOUNT é em centavos e nunca passa do subtotal.
 */
export class Discount {
  private constructor(
    public readonly type: DiscountType,
    public readonly value: number,
  ) {}

  static create(type: DiscountType, value: number): Discount {
    if (!Number.isInteger(value) || value <= 0) {
      throw new BadRequestError("O desconto deve ser um valor inteiro maior que zero.");
    }
    if (type === DiscountType.PERCENT && value > 10_000) {
      throw new BadRequestError("O desconto não pode passar de 100%.");
    }
    return new Discount(type, value);
  }

  amountFor(subtotalCents: number): number {
    if (this.type === DiscountType.PERCENT) return Math.round((subtotalCents * this.value) / 10_000);
    return Math.min(this.value, subtotalCents);
  }
}
