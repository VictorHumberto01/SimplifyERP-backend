import { container } from "tsyringe";
import { ITabRepository } from "@/modules/pos/repositories/tab-repository";
import { PrismaTabRepository } from "@/modules/pos/persistence/prisma/repositories/prisma-tab-repository";

container.registerSingleton<ITabRepository>("tabRepository", PrismaTabRepository);
