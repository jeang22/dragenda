CREATE TABLE "agenda_quotes" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "companyId" TEXT NOT NULL,
    "conversationId" TEXT,
    "phoneNorm" TEXT NOT NULL,
    "customerName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'coletando',
    "description" TEXT,
    "sizeCm" INTEGER,
    "bodyPart" TEXT,
    "firstTattoo" BOOLEAN,
    "notes" JSONB NOT NULL DEFAULT '[]',
    "references" JSONB NOT NULL DEFAULT '[]',
    "professionalKey" TEXT,
    "totalPriceCents" INTEGER,
    "sessions" INTEGER,
    "sessionMinutes" INTEGER,
    "depositCents" INTEGER,
    "messageToCustomer" TEXT,
    "sentAt" TIMESTAMPTZ(6),
    "history" JSONB NOT NULL DEFAULT '[]',
    "depositMode" TEXT,
    "depositStatus" TEXT,
    "depositPaidAt" TIMESTAMPTZ(6),
    "depositPaymentId" TEXT,
    "depositProof" JSONB,
    "bookingIds" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "agenda_quotes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "agenda_quotes_companyId_phoneNorm_status_idx" ON "agenda_quotes"("companyId", "phoneNorm", "status");
CREATE INDEX "agenda_quotes_companyId_updatedAt_idx" ON "agenda_quotes"("companyId", "updatedAt");
