-- Regras de integridade das tabelas relacionais da agenda/estoque que o Prisma não representa
-- (CHECKs e índices únicos parciais). Equivalem ao "hardening" do sistema de origem.

-- Catálogo
ALTER TABLE "barber_services"
  ADD CONSTRAINT "barber_services_duration_ck" CHECK ("duration_minutes" > 0),
  ADD CONSTRAINT "barber_services_price_ck" CHECK ("price" >= 0);

ALTER TABLE "professional_schedules"
  ADD CONSTRAINT "professional_schedules_weekday_ck" CHECK ("weekday" BETWEEN 0 AND 6),
  ADD CONSTRAINT "professional_schedules_range_ck" CHECK ("starts_at" < "ends_at");

-- Estoque
ALTER TABLE "stock_products"
  ADD CONSTRAINT "stock_products_quantity_ck" CHECK ("stock_quantity" >= 0),
  ADD CONSTRAINT "stock_products_threshold_ck" CHECK ("low_stock_threshold" >= 0);

ALTER TABLE "stock_movements"
  ADD CONSTRAINT "stock_movements_type_ck" CHECK ("movement_type" IN ('in', 'out')),
  ADD CONSTRAINT "stock_movements_quantity_ck" CHECK ("quantity" > 0);

ALTER TABLE "stock_reservations"
  ADD CONSTRAINT "stock_reservations_quantity_ck" CHECK ("quantity" > 0),
  ADD CONSTRAINT "stock_reservations_status_ck" CHECK ("status" IN ('active', 'consumed', 'cancelled', 'expired'));

ALTER TABLE "stock_adjustments"
  ADD CONSTRAINT "stock_adjustments_quantity_after_ck" CHECK ("quantity_after" >= 0);

CREATE UNIQUE INDEX "stock_movements_company_idempotency_uq" ON "stock_movements"("company_id", "idempotency_key") WHERE "idempotency_key" IS NOT NULL;
CREATE UNIQUE INDEX "stock_reservations_company_idempotency_uq" ON "stock_reservations"("company_id", "idempotency_key") WHERE "idempotency_key" IS NOT NULL;
CREATE UNIQUE INDEX "stock_adjustments_company_idempotency_uq" ON "stock_adjustments"("company_id", "idempotency_key") WHERE "idempotency_key" IS NOT NULL;

-- Atendimentos
ALTER TABLE "agenda_attendances"
  ADD CONSTRAINT "agenda_attendances_status_ck" CHECK ("status" IN ('open', 'closed', 'cancelled')),
  ADD CONSTRAINT "agenda_attendances_total_ck" CHECK ("total" >= 0);

ALTER TABLE "attendance_services"
  ADD CONSTRAINT "attendance_services_price_ck" CHECK ("unit_price" >= 0),
  ADD CONSTRAINT "attendance_services_quantity_ck" CHECK ("quantity" > 0),
  ADD CONSTRAINT "attendance_services_line_type_ck" CHECK ("line_type" IN ('base', 'extra'));

ALTER TABLE "attendance_products"
  ADD CONSTRAINT "attendance_products_price_ck" CHECK ("unit_price" >= 0),
  ADD CONSTRAINT "attendance_products_quantity_ck" CHECK ("quantity" > 0);

-- No máximo um atendimento aberto por agendamento
CREATE UNIQUE INDEX "agenda_attendances_one_open_booking_idx" ON "agenda_attendances"("company_id", "booking_id") WHERE "status" = 'open';

-- Idempotência e dedupe de mensagens
ALTER TABLE "idempotency_keys"
  ADD CONSTRAINT "idempotency_keys_status_ck" CHECK ("status" IN ('processing', 'completed', 'failed'));

ALTER TABLE "whatsapp_message_dedupe"
  ADD CONSTRAINT "whatsapp_message_dedupe_direction_ck" CHECK ("direction" IN ('in', 'out'));
