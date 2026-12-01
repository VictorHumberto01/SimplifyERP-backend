import { IRoute } from "@/core/types/route";
import { coreRoutes } from "@/modules/core/http/routes";
import { digitalMenuRoutes } from "@/modules/digital-menu/http/routes";

const v1Routes: IRoute[] = [...coreRoutes, ...digitalMenuRoutes];

export default v1Routes;
