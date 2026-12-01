import { BadRequestError } from "@/core/errors/bad-request.error";

const MAX_PRICE_CENTS = 100_000_00; // R$ 100.000,00 — evita erro de digitação absurdo

/** Preço em centavos (inteiro) — nunca float para dinheiro. */
export class Price {
  private constructor(private readonly _cents: number) {}

  get cents() {
    return this._cents;
  }

  static fromCents(cents: number): Price {
    if (!Number.isInteger(cents) || cents < 0) {
      throw new BadRequestError("O preço deve ser um valor em centavos, inteiro e não negativo.");
    }
    if (cents > MAX_PRICE_CENTS) {
      throw new BadRequestError("O preço informado é alto demais.");
    }
    return new Price(cents);
  }

  multiply(quantity: number): Price {
    return Price.fromCents(this._cents * quantity);
  }
}
