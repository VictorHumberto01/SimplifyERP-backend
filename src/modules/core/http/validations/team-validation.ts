import { array, boolean, mixed, object, string } from "yup";
import { ModuleKey } from "@prisma/client";
import { TOGGLEABLE_MODULES } from "@/modules/core/use-cases/module/list-enabled-modules.use-case";

const modulesField = array(mixed<ModuleKey>().oneOf(TOGGLEABLE_MODULES, "Módulo inválido").required())
  .min(1, "Escolha pelo menos um módulo para a estação");
const pinField = string().matches(/^\d{4,8}$/, "O PIN deve ter de 4 a 8 números");
const passwordField = string()
  .min(8, "A senha deve ter no mínimo 8 caracteres")
  .matches(/[A-Z]/, "A senha deve conter uma letra maiúscula")
  .matches(/[0-9]/, "A senha deve conter um número");

export class TeamValidation {
  public static createOperator() {
    return object({
      body: object({
        name: string().trim().min(2, "Nome inválido").max(60, "Nome muito longo").required("Nome é obrigatório"),
        pin: pinField.required("Informe o PIN do operador"),
        workstationIds: array(string().uuid("Estação inválida").required()).default([]),
      }).noUnknown(true, "O cadastro contém campos não permitidos"),
    });
  }

  public static updateOperator() {
    return object({
      params: object({ accountId: string().uuid("ID inválido").required() }),
      body: object({
        name: string().trim().min(2, "Nome inválido").max(60, "Nome muito longo"),
        pin: pinField,
        workstationIds: array(string().uuid("Estação inválida").required()),
      }).noUnknown(true),
    });
  }

  public static adminPin() {
    return object({ body: object({ pin: pinField.required("Informe o PIN") }).noUnknown(true) });
  }

  public static operatorParam() {
    return object({ params: object({ accountId: string().uuid("ID inválido").required() }) });
  }

  public static pairDevice() {
    return object({
      body: object({ code: string().trim().min(8, "Código inválido").max(12, "Código inválido").required("Informe o código") }).noUnknown(true),
    });
  }

  public static terminalSession() {
    return object({ body: object({ pin: string().trim().max(8).required("Informe o PIN") }).noUnknown(true) });
  }

  public static createWorkstation() {
    return object({
      body: object({
        name: string().trim().min(2, "Nome da estação muito curto").max(40, "Nome da estação muito longo").required("Informe o nome da estação"),
        modules: modulesField.required("Escolha pelo menos um módulo para a estação"),
      }).noUnknown(true),
    });
  }

  public static updateWorkstation() {
    return object({
      params: object({ workstationId: string().uuid("ID inválido").required() }),
      body: object({
        name: string().trim().min(2, "Nome da estação muito curto").max(40, "Nome da estação muito longo"),
        modules: modulesField,
      }).noUnknown(true),
    });
  }

  public static workstationParam() {
    return object({ params: object({ workstationId: string().uuid("ID inválido").required() }) });
  }

  public static createConsultant() {
    return object({
      body: object({
        name: string().trim().min(2, "Nome inválido").required("Nome é obrigatório"),
        email: string().trim().lowercase().email("Formato de e-mail inválido").required("E-mail é obrigatório"),
        password: passwordField.required("Senha é obrigatória"),
      }).noUnknown(true),
    });
  }

  public static setTenantModule() {
    return object({
      params: object({
        tenantId: string().uuid("ID inválido").required(),
        module: mixed<ModuleKey>().oneOf(TOGGLEABLE_MODULES, "Módulo inválido").required(),
      }),
      body: object({ allowed: boolean().required("O campo 'allowed' é obrigatório") }).noUnknown(true),
    });
  }
}
