-- CreateTable
CREATE TABLE "WhatsAppOutboxMessage" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "companyId" TEXT NOT NULL,
    "toPhone" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "priority" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "notBefore" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(6),
    "dedupeKey" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "sentAt" TIMESTAMPTZ(6),
    "providerMessageId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WhatsAppOutboxMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppOptOut" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "companyId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WhatsAppOptOut_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WhatsAppOutboxMessage_companyId_status_priority_notBefore_idx" ON "WhatsAppOutboxMessage"("companyId", "status", "priority", "notBefore");

-- CreateIndex
CREATE INDEX "WhatsAppOutboxMessage_companyId_toPhone_priority_createdAt_idx" ON "WhatsAppOutboxMessage"("companyId", "toPhone", "priority", "createdAt");

-- CreateIndex
CREATE INDEX "WhatsAppOutboxMessage_status_updatedAt_idx" ON "WhatsAppOutboxMessage"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppOutboxMessage_companyId_dedupeKey_active_key" ON "WhatsAppOutboxMessage"("companyId", "dedupeKey") WHERE ("dedupeKey" IS NOT NULL AND status <> 'CANCELLED');

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppOptOut_companyId_phone_key" ON "WhatsAppOptOut"("companyId", "phone");

-- AddForeignKey
ALTER TABLE "WhatsAppOutboxMessage" ADD CONSTRAINT "WhatsAppOutboxMessage_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "WhatsAppOptOut" ADD CONSTRAINT "WhatsAppOptOut_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
