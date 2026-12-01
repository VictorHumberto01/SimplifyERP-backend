-- AlterTable
ALTER TABLE "tabs" ADD COLUMN     "workstationId" TEXT;

-- CreateIndex
CREATE INDEX "tabs_establishmentId_workstationId_status_idx" ON "tabs"("establishmentId", "workstationId", "status");

