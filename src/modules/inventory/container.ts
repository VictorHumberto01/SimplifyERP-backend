import { container } from "tsyringe";
import { IProductRepository } from "@/modules/inventory/repositories/product-repository";
import { PrismaProductRepository } from "@/modules/inventory/persistence/prisma/repositories/prisma-product-repository";
import {
  IInventoryCountRepository,
  IPurchaseEntryRepository,
  ISupplierRepository,
} from "@/modules/inventory/repositories/procurement-repositories";
import {
  PrismaInventoryCountRepository,
  PrismaPurchaseEntryRepository,
  PrismaSupplierRepository,
} from "@/modules/inventory/persistence/prisma/repositories/prisma-procurement-repositories";

container.registerSingleton<IProductRepository>("productRepository", PrismaProductRepository);
container.registerSingleton<ISupplierRepository>("supplierRepository", PrismaSupplierRepository);
container.registerSingleton<IPurchaseEntryRepository>("purchaseEntryRepository", PrismaPurchaseEntryRepository);
container.registerSingleton<IInventoryCountRepository>("inventoryCountRepository", PrismaInventoryCountRepository);
