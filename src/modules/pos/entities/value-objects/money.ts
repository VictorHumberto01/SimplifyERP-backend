import { BadRequestError } from "@/core/errors/bad-request.error";

const MAX_CENTS = 10_000_000_00; // R$ 10 milhões: barra erro de digitação absurdo

/** Valor em centavos (inteiro, nunca float). */
export class Money {
  private constructor(private readonly _cents: number) {}

  get cents() {
    return this._cents;
  }

  static fromCents(cents: number, label = "O valor"): Money {
    if (!Number.isInteger(cents) || cents < 0) {
      throw new BadRequestError(`${label} deve ser em centavos, inteiro e não negativo.`);
    }
    if (cents > MAX_CENTS) throw new BadRequestError(`${label} é alto demais.`);
    return new Money(cents);
  }
}
