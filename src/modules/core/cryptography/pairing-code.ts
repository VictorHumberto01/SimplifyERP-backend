import { hashToken } from "@/core/utils/hash-token";
import { randomBytes, randomInt } from "crypto";

// Sem 0/O, 1/I/L: o código é lido no painel e digitado no computador da estação.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

/** Validade do código de pareamento, como os "device codes" do Square (48h). */
export const PAIRING_CODE_TTL_MS = 48 * 60 * 60 * 1000;

export class PairingCode {
  /** Código legível, ex.: "K7QM-4XPA". */
  static generate(): string {
    const chars = Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]);
    return `${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
  }

  /** Aceita com ou sem hífen/espaço e em minúsculas. */
  static normalize(input: string): string {
    return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  static hash(code: string): string {
    return hashToken(`pairing:${PairingCode.normalize(code)}`);
  }

  /** Token do dispositivo: fica num cookie httpOnly do computador pareado. */
  static generateDeviceToken(): string {
    return randomBytes(32).toString("base64url");
  }

  static hashDeviceToken(token: string): string {
    return hashToken(`device:${token}`);
  }
}
