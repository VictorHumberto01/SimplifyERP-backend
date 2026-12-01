import { boolean, mixed, number, object, string } from "yup";
import { PRODUCT_UNITS, ProductUnit } from "@/modules/inventory/entities/product";

const cents = (label: string) => number().typeError(`${label} inválido`).integer(`${label} deve ser em centavos`).min(0, `${label} inválido`);
const productId = object({ productId: string().uuid("Produto inválido").required() });

const fields = {
  name: string().trim().min(2, "Nome muito curto").max(80, "Nome muito longo"),
  sku: string().trim().max(40).nullable(),
  barcode: string().trim().max(32).nullable(),
  category: string().trim().max(40).nullable(),
  unit: mixed<ProductUnit>().oneOf([...PRODUCT_UNITS], "Unidade inválida"),
  priceCents: cents("Preço"),
  costCents: cents("Custo").nullable(),
  trackStock: boolean(),
  minStock: number().typeError("Estoque mínimo inválido").integer().min(0),
  active: boolean(),
};

export class InventoryValidation {
  static createProduct() {
    return object({
      body: object({
        ...fields,
        name: fields.name.required("Nome é obrigatório"),
        priceCents: fields.priceCents.required("Preço é obrigatório"),
        initialStock: number().typeError("Saldo inicial inválido").integer().min(0),
      }).noUnknown(true, "O cadastro contém campos não permitidos"),
    });
  }

  static updateProduct() {
    return object({ params: productId, body: object(fields).noUnknown(true) });
  }

  static productParam() {
    return object({ params: productId });
  }

  static stockEntry() {
    return object({
      params: productId,
      body: object({
        type: mixed<"IN" | "ADJUSTMENT">().oneOf(["IN", "ADJUSTMENT"], "Tipo inválido").required(),
        quantity: number().typeError("Quantidade inválida").integer("Quantidade inteira").required("Quantidade é obrigatória"),
        reason: string().trim().max(140).nullable(),
      }).noUnknown(true),
    });
  }
}
