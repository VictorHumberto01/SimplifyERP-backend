import { ModuleKey } from "@prisma/client";

interface IModuleStatusView {
  module: ModuleKey;
  allowed: boolean;
  enabled: boolean;
  active: boolean;
  accessible?: boolean;
}

export class EnabledModulePresenter {
  static toHttp(modules: IModuleStatusView[]) {
    return modules.map(({ module, allowed, enabled, active, accessible }) => ({
      module,
      allowed,
      enabled,
      active,
      accessible: accessible ?? active,
    }));
  }
}
