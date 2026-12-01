import { mixed, number, object, string } from "yup";
import { isValidBusinessDate } from "@/core/utils/business-date";
import { MAX_TAB_ITEM_QUANTITY } from "@/modules/pos/entities/tab-item";
import { DiscountType } from "@/modules/pos/entities/value-objects/discount";
import { PaymentMethod } from "@/modules/pos/entities/tab-payment";

const uuid = (label: string) => string().uuid(`${label} inválido`).required(`${label} é obrigatório`);
const cents = (label: string) => number().typeError(`${label} inválido`).integer(`${label} deve ser em centavos`).min(0, `${label} inválido`);
const businessDate = () =>
  string().test("business-date", "Data inválida (use AAAA-MM-DD)", (value) => value == null || isValidBusinessDate(value));
const quantity = number()
  .typeError("Quantidade inválida")
  .integer("Quantidade inválida")
  .min(1, "Quantidade mínima é 1")
  .max(MAX_TAB_ITEM_QUANTITY, `Quantidade máxima é ${MAX_TAB_ITEM_QUANTITY}`);

export class PosValidation {
  static tabParam() {
    return object({ params: object({ tabId: uuid("Comanda") }) });
  }

  static openTab() {
    return object({
      body: object({ label: string().trim().max(40, "Nome muito longo").nullable() }).noUnknown(true).default({}),
    });
  }

  static addItem() {
    return object({
      params: object({ tabId: uuid("Comanda") }),
      body: object({
        productId: string().uuid("Produto inválido").nullable(),
        menuItemId: string().uuid("Produto inválido").nullable(),
        name: string().trim().max(80, "Nome muito longo").nullable(),
        unitPriceCents: cents("Preço").nullable(),
        quantity: quantity.required("Quantidade é obrigatória"),
        notes: string().trim().max(140, "Observação muito longa").nullable(),
      }).noUnknown(true),
    });
  }

  static updateItem() {
    return object({
      params: object({ tabId: uuid("Comanda"), itemId: uuid("Item") }),
      body: object({ quantity: quantity.required("Quantidade é obrigatória") }).noUnknown(true),
    });
  }

  static itemParam() {
    return object({ params: object({ tabId: uuid("Comanda"), itemId: uuid("Item") }) });
  }

  static setDiscount() {
    return object({
      params: object({ tabId: uuid("Comanda") }),
      body: object({
        type: mixed<DiscountType>().oneOf(Object.values(DiscountType), "Tipo de desconto inválido").nullable(),
        value: number().typeError("Valor inválido").integer().min(0).nullable(),
      }).noUnknown(true),
    });
  }

  static registerPayment() {
    return object({
      params: object({ tabId: uuid("Comanda") }),
      body: object({
        method: mixed<PaymentMethod>().oneOf(Object.values(PaymentMethod), "Forma de pagamento inválida").required("Forma de pagamento é obrigatória"),
        amountCents: cents("Valor").min(1, "Valor deve ser maior que zero").required("Valor é obrigatório"),
        receivedCents: cents("Valor recebido").nullable(),
      }).noUnknown(true),
    });
  }

  static refundPayment() {
    return object({
      params: object({ tabId: uuid("Venda"), paymentId: uuid("Pagamento") }),
      body: object({ adminPin: string().trim().max(8).nullable() }).noUnknown(true).default({}),
    });
  }

  static cancelTab() {
    return object({
      params: object({ tabId: uuid("Comanda") }),
      body: object({
        reason: string().trim().min(3, "Informe o motivo").max(200).required("Informe o motivo"),
        adminPin: string().trim().max(8).nullable(),
      }).noUnknown(true),
    });
  }

  static openCash() {
    return object({
      body: object({ openingFloatCents: cents("Fundo de troco").max(100_000_000).required("Informe o fundo de troco") }).noUnknown(true),
    });
  }

  static cashMovement() {
    return object({
      body: object({
        amountCents: cents("Valor").min(1, "Valor deve ser maior que zero").max(100_000_000).required("Informe o valor"),
        reason: string().trim().max(200, "Motivo muito longo").nullable(),
        adminPin: string().trim().max(8).nullable(),
      }).noUnknown(true),
    });
  }

  private static counted() {
    const shape = Object.fromEntries(Object.values(PaymentMethod).map((m) => [m, cents("Valor contado").max(100_000_000).nullable()]));
    return object(shape).noUnknown(true, "Forma de pagamento inválida");
  }

  static closeCash() {
    return object({
      body: object({
        counted: PosValidation.counted().required("Informe o valor contado"),
        notes: string().trim().max(300, "Observação muito longa").nullable(),
      }).noUnknown(true),
    });
  }

  static closeCashById() {
    return object({
      params: object({ sessionId: uuid("Caixa") }),
      body: object({
        counted: PosValidation.counted().required("Informe o valor contado"),
        notes: string().trim().max(300, "Observação muito longa").nullable(),
      }).noUnknown(true),
    });
  }

  static dateQuery() {
    return object({
      query: object({ date: businessDate().nullable() }),
    });
  }

  static closeDay() {
    return object({
      body: object({ date: businessDate().required("Informe a data") }).noUnknown(true),
    });
  }
}
