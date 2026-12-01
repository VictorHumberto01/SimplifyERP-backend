import { array, boolean, mixed, number, object, string } from "yup";
import { MAX_ITEM_QUANTITY } from "@/modules/digital-menu/entities/order-item";
import { MAX_ORDER_LINES } from "@/modules/digital-menu/entities/order";
import { OrderStatus } from "@/modules/digital-menu/entities/value-objects/order-status";

const uuidParam = (label: string) => string().uuid(`${label} inválido`).required(`${label} é obrigatório`);
const priceCents = number()
  .typeError("O preço deve ser um número")
  .integer("O preço deve ser informado em centavos")
  .min(0, "O preço não pode ser negativo");
const optionalText = (max: number, label: string) =>
  string().trim().max(max, `${label} deve ter no máximo ${max} caracteres`).nullable().optional();

const menuItemFields = {
  name: string().trim().min(2, "O nome do item deve ter pelo menos 2 caracteres").max(80, "Nome muito longo"),
  description: optionalText(300, "A descrição"),
  category: optionalText(40, "A categoria"),
  priceCents,
  available: boolean(),
};

export class DigitalMenuValidation {
  static setPublished() {
    return object({
      body: object({ published: boolean().required("O campo 'published' é obrigatório") }).noUnknown(true),
    });
  }

  static createItem() {
    return object({
      body: object({
        ...menuItemFields,
        name: menuItemFields.name.required("O nome do item é obrigatório"),
        priceCents: priceCents.required("O preço é obrigatório"),
      }).noUnknown(true, "O item contém campos não permitidos"),
    });
  }

  static updateItem() {
    return object({
      params: object({ itemId: uuidParam("ID do item") }),
      body: object({
        ...menuItemFields,
        position: number().integer().min(0),
      }).noUnknown(true, "O item contém campos não permitidos"),
    });
  }

  static itemParam() {
    return object({ params: object({ itemId: uuidParam("ID do item") }) });
  }

  static createTable() {
    return object({
      body: object({
        label: string().trim().min(1, "Informe o nome da mesa").max(30, "Nome da mesa muito longo").required("Informe o nome da mesa"),
      }).noUnknown(true),
    });
  }

  static updateTable() {
    return object({
      params: object({ tableId: uuidParam("ID da mesa") }),
      body: DigitalMenuValidation.createTable().fields.body,
    });
  }

  static tableParam() {
    return object({ params: object({ tableId: uuidParam("ID da mesa") }) });
  }

  static changeOrderStatus() {
    return object({
      params: object({ orderId: uuidParam("ID do pedido") }),
      body: object({
        status: mixed<OrderStatus>().oneOf(Object.values(OrderStatus), "Status inválido").required("Status é obrigatório"),
      }).noUnknown(true),
    });
  }

  static kitchenSettings() {
    return object({
      body: object({
        warningAfterMinutes: number().typeError("Informe um número").integer().min(1).max(240).required(),
        lateAfterMinutes: number().typeError("Informe um número").integer().min(1).max(240).required(),
      }).noUnknown(true),
    });
  }

  static publicToken() {
    return object({ params: object({ token: string().max(64).required() }) });
  }

  static publicOrder() {
    return object({
      params: object({ token: string().max(64).required() }),
      body: object({
        customerName: optionalText(60, "O nome"),
        notes: optionalText(300, "A observação"),
        items: array(
          object({
            menuItemId: string().uuid("Item inválido").required("Item inválido"),
            quantity: number()
              .typeError("Quantidade inválida")
              .integer("Quantidade inválida")
              .min(1, "Quantidade mínima é 1")
              .max(MAX_ITEM_QUANTITY, `Quantidade máxima é ${MAX_ITEM_QUANTITY}`)
              .required("Quantidade é obrigatória"),
            notes: optionalText(140, "A observação do item"),
          }).noUnknown(true),
        )
          .min(1, "Adicione pelo menos um item ao pedido")
          .max(MAX_ORDER_LINES, `O pedido pode ter no máximo ${MAX_ORDER_LINES} itens diferentes`)
          .required("Adicione pelo menos um item ao pedido"),
      }).noUnknown(true, "O pedido contém campos não permitidos"),
    });
  }

  static publicOrderParam() {
    return object({
      params: object({ token: string().max(64).required(), orderId: uuidParam("ID do pedido") }),
    });
  }
}
