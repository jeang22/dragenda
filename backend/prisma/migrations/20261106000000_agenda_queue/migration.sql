-- CreateTable
CREATE TABLE "AgendaQueueTicket" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "companyId" TEXT NOT NULL,
    "dateKey" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "customerId" TEXT,
    "customerName" TEXT NOT NULL,
    "phone" TEXT,
    "serviceKey" TEXT NOT NULL,
    "professionalKey" TEXT,
    "assignedProfessionalKey" TEXT,
    "status" TEXT NOT NULL DEFAULT 'WAITING',
    "origin" TEXT NOT NULL DEFAULT 'site',
    "skipCount" INTEGER NOT NULL DEFAULT 0,
    "orderAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "calledAt" TIMESTAMPTZ(6),
    "startedAt" TIMESTAMPTZ(6),
    "finishedAt" TIMESTAMPTZ(6),
    "bookingId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgendaQueueTicket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AgendaQueueTicket_companyId_dateKey_number_key" ON "AgendaQueueTicket"("companyId", "dateKey", "number");

-- CreateIndex
CREATE INDEX "AgendaQueueTicket_companyId_dateKey_status_orderAt_idx" ON "AgendaQueueTicket"("companyId", "dateKey", "status", "orderAt");

-- CreateIndex
CREATE INDEX "AgendaQueueTicket_customerId_status_idx" ON "AgendaQueueTicket"("customerId", "status");

-- AddForeignKey
ALTER TABLE "AgendaQueueTicket" ADD CONSTRAINT "AgendaQueueTicket_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaQueueTicket" ADD CONSTRAINT "AgendaQueueTicket_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- Um cliente com mais de uma senha ativa no mesmo dia confundiria a fila
CREATE UNIQUE INDEX "AgendaQueueTicket_one_active_per_customer" ON "AgendaQueueTicket"("companyId", "dateKey", "customerId") WHERE "customerId" IS NOT NULL AND "status" IN ('WAITING', 'CALLED', 'IN_SERVICE');
