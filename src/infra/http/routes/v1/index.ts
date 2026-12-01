import { IRoute } from "@/core/types/route";
import { coreRoutes } from "@/modules/core/http/routes";
import { digitalMenuRoutes } from "@/modules/digital-menu/http/routes";
import { posModuleRoutes } from "@/modules/pos/http/routes";
import { inventoryModuleRoutes } from "@/modules/inventory/http/routes";

const v1Routes: IRoute[] = [...coreRoutes, ...digitalMenuRoutes, ...posModuleRoutes, ...inventoryModuleRoutes];

export default v1Routes;
