-- CreateTable
CREATE TABLE "AgendaLoyaltyRedemption" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "companyId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "attendanceId" TEXT NOT NULL,
    "stampsUsed" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgendaLoyaltyRedemption_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AgendaLoyaltyRedemption_attendanceId_key" ON "AgendaLoyaltyRedemption"("attendanceId");

-- CreateIndex
CREATE INDEX "AgendaLoyaltyRedemption_companyId_phone_idx" ON "AgendaLoyaltyRedemption"("companyId", "phone");

-- AddForeignKey
ALTER TABLE "AgendaLoyaltyRedemption" ADD CONSTRAINT "AgendaLoyaltyRedemption_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
