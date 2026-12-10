-- Planos passam a ter tipo de negócio. Os existentes ("agenda") valiam para todos.
UPDATE "Plan" SET "segment" = 'todos' WHERE "segment" = 'agenda';

-- Cupom pode valer só para um tipo de negócio (null = todos).
ALTER TABLE "saas_coupons" ADD COLUMN "segment" TEXT;
