-- CreateEnum
CREATE TYPE "TabStatus" AS ENUM ('OPEN', 'CLOSED', 'CANCELED');

-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('PERCENT', 'AMOUNT');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CREDIT_CARD', 'DEBIT_CARD', 'PIX', 'VOUCHER', 'OTHER');

-- CreateTable
CREATE TABLE "tabs" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "businessDate" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "tableId" TEXT,
    "status" "TabStatus" NOT NULL DEFAULT 'OPEN',
    "discountType" "DiscountType",
    "discountValue" INTEGER,
    "subtotalCents" INTEGER NOT NULL DEFAULT 0,
    "totalCents" INTEGER NOT NULL DEFAULT 0,
    "openedById" TEXT,
    "closedById" TEXT,
    "cancelReason" TEXT,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "canceledAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tabs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tab_items" (
    "id" TEXT NOT NULL,
    "tabId" TEXT NOT NULL,
    "menuItemId" TEXT,
    "name" TEXT NOT NULL,
    "unitPriceCents" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "notes" TEXT,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "orderId" TEXT,
    "orderNumber" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tab_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tab_payments" (
    "id" TEXT NOT NULL,
    "tabId" TEXT NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "receivedCents" INTEGER,
    "changeCents" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tab_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tab_counters" (
    "establishmentId" TEXT NOT NULL,
    "businessDate" TEXT NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "tab_counters_pkey" PRIMARY KEY ("establishmentId","businessDate")
);

-- CreateIndex
CREATE INDEX "tabs_establishmentId_status_idx" ON "tabs"("establishmentId", "status");

-- CreateIndex
CREATE INDEX "tabs_establishmentId_tableId_status_idx" ON "tabs"("establishmentId", "tableId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "tabs_establishmentId_businessDate_number_key" ON "tabs"("establishmentId", "businessDate", "number");

-- CreateIndex
CREATE INDEX "tab_items_tabId_idx" ON "tab_items"("tabId");

-- CreateIndex
CREATE INDEX "tab_payments_tabId_idx" ON "tab_payments"("tabId");

-- AddForeignKey
ALTER TABLE "tab_items" ADD CONSTRAINT "tab_items_tabId_fkey" FOREIGN KEY ("tabId") REFERENCES "tabs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tab_payments" ADD CONSTRAINT "tab_payments_tabId_fkey" FOREIGN KEY ("tabId") REFERENCES "tabs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

