import { BadRequestError } from "@/core/errors/bad-request.error";
import { randomBytes } from "crypto";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

/**
 * Token opaco impresso no QR Code da mesa. É a única "credencial" do cliente
 * na página pública, então precisa ser imprevisível (128 bits aleatórios).
 */
export class QrCodeToken {
  private constructor(private readonly _value: string) {}

  get value() {
    return this._value;
  }

  static generate(): QrCodeToken {
    return new QrCodeToken(randomBytes(16).toString("base64url"));
  }

  static load(value: string): QrCodeToken {
    if (!TOKEN_PATTERN.test(value)) {
      throw new BadRequestError("Código de mesa inválido.");
    }
    return new QrCodeToken(value);
  }

  static isValid(value: string): boolean {
    return TOKEN_PATTERN.test(value);
  }
}
