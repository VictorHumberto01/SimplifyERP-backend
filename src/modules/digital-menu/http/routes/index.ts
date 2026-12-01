import { IRoute } from "@/core/types/route";
import { kitchenRoutes, menuRoutes, tableRoutes } from "./digital-menu-routes";
import { publicMenuRoutes } from "./public-menu-routes";

export const digitalMenuRoutes: IRoute[] = [
  { path: "/v1/menu", route: menuRoutes },
  { path: "/v1/tables", route: tableRoutes },
  { path: "/v1/kitchen", route: kitchenRoutes },
  { path: "/v1/public", route: publicMenuRoutes },
];
