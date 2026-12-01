import { container } from "tsyringe";
import { IProductRepository } from "@/modules/inventory/repositories/product-repository";
import { PrismaProductRepository } from "@/modules/inventory/persistence/prisma/repositories/prisma-product-repository";

container.registerSingleton<IProductRepository>("productRepository", PrismaProductRepository);
