import { container } from "tsyringe";
import { IMenuRepository } from "@/modules/digital-menu/repositories/menu-repository";
import { ITableRepository } from "@/modules/digital-menu/repositories/table-repository";
import { IOrderRepository } from "@/modules/digital-menu/repositories/order-repository";
import { IKitchenSettingsRepository } from "@/modules/digital-menu/repositories/kitchen-settings-repository";
import { PrismaMenuRepository } from "@/modules/digital-menu/persistence/prisma/repositories/prisma-menu-repository";
import { PrismaTableRepository } from "@/modules/digital-menu/persistence/prisma/repositories/prisma-table-repository";
import { PrismaOrderRepository } from "@/modules/digital-menu/persistence/prisma/repositories/prisma-order-repository";
import { PrismaKitchenSettingsRepository } from "@/modules/digital-menu/persistence/prisma/repositories/prisma-kitchen-settings-repository";

container.registerSingleton<IMenuRepository>("menuRepository", PrismaMenuRepository);
container.registerSingleton<ITableRepository>("tableRepository", PrismaTableRepository);
container.registerSingleton<IOrderRepository>("orderRepository", PrismaOrderRepository);
container.registerSingleton<IKitchenSettingsRepository>("kitchenSettingsRepository", PrismaKitchenSettingsRepository);
