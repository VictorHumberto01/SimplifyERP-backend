-- AlterTable
ALTER TABLE "users" ADD COLUMN     "workstationId" TEXT;

-- AlterTable
ALTER TABLE "enabled_modules" ADD COLUMN     "allowed" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "workstations" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "modules" "ModuleKey"[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "workstations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "workstations_tenantId_idx" ON "workstations"("tenantId");

-- CreateIndex
CREATE INDEX "users_workstationId_idx" ON "users"("workstationId");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_workstationId_fkey" FOREIGN KEY ("workstationId") REFERENCES "workstations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workstations" ADD CONSTRAINT "workstations_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Antes não existia "liberado pela Simplify": o signup ligava Cardápio Digital e PDV
-- e o dono podia ligar qualquer outro. Para não desligar nada que esteja em uso,
-- consideramos liberados os módulos padrão do signup e os que estão ligados hoje.
-- Linhas desligadas de outros módulos (ex. dono ligou e desligou Estoque) ficam
-- não liberadas — o consultor libera se fizer parte do plano.
UPDATE "enabled_modules" SET "allowed" = true
WHERE "module" IN ('DIGITAL_MENU', 'POS') OR "enabled" = true;
