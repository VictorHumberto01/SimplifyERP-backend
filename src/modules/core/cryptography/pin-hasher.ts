import { BadRequestError } from "@/core/errors/bad-request.error";
import env from "@/infra/env";
import { createHmac } from "crypto";

const PIN_PATTERN = /^\d{4,8}$/;

/**
 * PIN do operador no terminal (como o "passcode" do Square/Toast ou o PIN do
 * Odoo POS). Precisa ser buscável — o operador digita só o PIN, sem usuário —,
 * então usamos HMAC determinístico com o segredo do servidor em vez de bcrypt.
 * O tenant entra na chave, então o mesmo PIN em restaurantes diferentes gera
 * hashes diferentes.
 */
export class PinHasher {
  static assertValid(pin: string) {
    if (!PIN_PATTERN.test(pin)) {
      throw new BadRequestError("O PIN deve ter de 4 a 8 números.");
    }
  }

  static hash(tenantId: string, pin: string): string {
    PinHasher.assertValid(pin);
    return createHmac("sha256", env.jwt.secret).update(`pin:${tenantId}:${pin}`).digest("hex");
  }
}
