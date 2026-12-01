import { array, boolean, mixed, number, object, string } from "yup";
import { PRODUCT_UNITS, ProductUnit } from "@/modules/inventory/entities/product";

const cents = (label: string) => number().typeError(`${label} inválido`).integer(`${label} deve ser em centavos`).min(0, `${label} inválido`);
const productId = object({ productId: string().uuid("Produto inválido").required() });

const fields = {
  name: string().trim().min(2, "Nome muito curto").max(80, "Nome muito longo"),
  sku: string().trim().max(40).nullable(),
  barcode: string().trim().max(32).nullable(),
  category: string().trim().max(40).nullable(),
  brand: string().trim().max(40).nullable(),
  supplierId: string().uuid("Fornecedor inválido").nullable(),
  maxStock: number().typeError("Estoque ideal inválido").integer().min(0).nullable(),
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
        type: mixed<"IN" | "ADJUSTMENT" | "LOSS" | "INTERNAL_USE">()
          .oneOf(["IN", "ADJUSTMENT", "LOSS", "INTERNAL_USE"], "Tipo inválido")
          .required(),
        quantity: number().typeError("Quantidade inválida").integer("Quantidade inteira").required("Quantidade é obrigatória"),
        reason: string().trim().max(140).nullable(),
      }).noUnknown(true),
    });
  }

  static idParam() {
    return object({ params: object({ id: string().uuid("ID inválido").required() }) });
  }

  static supplier(required: boolean) {
    const name = string().trim().min(2, "Nome muito curto").max(80, "Nome muito longo");
    return object({
      ...(required ? {} : { params: object({ id: string().uuid("ID inválido").required() }) }),
      body: object({
        name: required ? name.required("Nome é obrigatório") : name,
        document: string().trim().max(20).nullable(),
        contactName: string().trim().max(80).nullable(),
        email: string().trim().max(120).nullable(),
        phone: string().trim().max(30).nullable(),
        notes: string().trim().max(300).nullable(),
        active: boolean(),
      }).noUnknown(true),
    });
  }

  static purchase(withId: boolean) {
    return object({
      ...(withId ? { params: object({ id: string().uuid("ID inválido").required() }) } : {}),
      body: object({
        supplierId: string().uuid("Fornecedor inválido").nullable(),
        documentNumber: string().trim().max(60).nullable(),
        issuedAt: string().nullable().matches(/^\d{4}-\d{2}-\d{2}/, { message: "Data inválida", excludeEmptyString: true }),
        notes: string().trim().max(300).nullable(),
        items: array(
          object({
            productId: string().uuid("Produto inválido").required(),
            quantity: number().typeError("Quantidade inválida").integer().min(1).required(),
            unitCostCents: number().typeError("Custo inválido").integer().min(0).required(),
          }).noUnknown(true),
        ).max(500),
      }).noUnknown(true),
    });
  }

  static startCount() {
    return object({
      body: object({ category: string().trim().max(40).nullable(), notes: string().trim().max(300).nullable() })
        .noUnknown(true)
        .default({}),
    });
  }

  static setCounts() {
    return object({
      params: object({ id: string().uuid("ID inválido").required() }),
      body: object({
        items: array(
          object({
            productId: string().uuid().required(),
            countedQuantity: number().typeError("Quantidade inválida").integer().min(0).nullable(),
          }).noUnknown(true),
        )
          .max(5000)
          .required(),
      }).noUnknown(true),
    });
  }
}
