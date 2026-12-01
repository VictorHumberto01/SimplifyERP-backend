-- Estações viram "computadores pareados" (código de pareamento + token do dispositivo)
-- e operadores passam a entrar com PIN em uma ou mais estações (N:N).

-- AlterTable
ALTER TABLE "workstations" ADD COLUMN     "deviceTokenHash" TEXT,
ADD COLUMN     "lastSeenAt" TIMESTAMP(3),
ADD COLUMN     "pairedAt" TIMESTAMP(3),
ADD COLUMN     "pairingCodeExpiresAt" TIMESTAMP(3),
ADD COLUMN     "pairingCodeHash" TEXT;

-- CreateTable
CREATE TABLE "workstation_operators" (
    "workstationId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workstation_operators_pkey" PRIMARY KEY ("workstationId","accountId")
);

-- Preserva o vínculo atual operador -> estação antes de remover a coluna.
INSERT INTO "workstation_operators" ("workstationId", "accountId")
SELECT "workstationId", "id" FROM "users" WHERE "workstationId" IS NOT NULL;

-- DropForeignKey
ALTER TABLE "users" DROP CONSTRAINT "users_workstationId_fkey";

-- DropIndex
DROP INDEX "users_workstationId_idx";

-- AlterTable
ALTER TABLE "users" DROP COLUMN "workstationId",
ADD COLUMN     "pinHash" TEXT;

-- CreateIndex
CREATE INDEX "workstation_operators_accountId_idx" ON "workstation_operators"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "users_tenantId_pinHash_key" ON "users"("tenantId", "pinHash");

-- CreateIndex
CREATE UNIQUE INDEX "workstations_pairingCodeHash_key" ON "workstations"("pairingCodeHash");

-- CreateIndex
CREATE UNIQUE INDEX "workstations_deviceTokenHash_key" ON "workstations"("deviceTokenHash");

-- AddForeignKey
ALTER TABLE "workstation_operators" ADD CONSTRAINT "workstation_operators_workstationId_fkey" FOREIGN KEY ("workstationId") REFERENCES "workstations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workstation_operators" ADD CONSTRAINT "workstation_operators_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
