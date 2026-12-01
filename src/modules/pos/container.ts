import { container } from "tsyringe";
import { ITabRepository } from "@/modules/pos/repositories/tab-repository";
import { ICashSessionRepository, IDailyClosingRepository } from "@/modules/pos/repositories/cash-repositories";
import { PrismaCashSessionRepository, PrismaDailyClosingRepository } from "@/modules/pos/persistence/prisma/repositories/prisma-cash-repositories";
import { PrismaTabRepository } from "@/modules/pos/persistence/prisma/repositories/prisma-tab-repository";

container.registerSingleton<ITabRepository>("tabRepository", PrismaTabRepository);
container.registerSingleton<ICashSessionRepository>("cashSessionRepository", PrismaCashSessionRepository);
container.registerSingleton<IDailyClosingRepository>("dailyClosingRepository", PrismaDailyClosingRepository);
