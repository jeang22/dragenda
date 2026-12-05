-- CreateTable
CREATE TABLE "AgendaWeakDaySuggestion" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "companyId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "occupancyNow" DOUBLE PRECISION NOT NULL,
    "occupancyBaseline" DOUBLE PRECISION NOT NULL,
    "suggestedPercent" INTEGER NOT NULL DEFAULT 15,
    "audienceSize" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'SUGGESTED',
    "couponId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgendaWeakDaySuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AgendaWeakDaySuggestion_companyId_day_key" ON "AgendaWeakDaySuggestion"("companyId", "day");

-- CreateIndex
CREATE INDEX "AgendaWeakDaySuggestion_status_day_idx" ON "AgendaWeakDaySuggestion"("status", "day");

-- AddForeignKey
ALTER TABLE "AgendaWeakDaySuggestion" ADD CONSTRAINT "AgendaWeakDaySuggestion_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
