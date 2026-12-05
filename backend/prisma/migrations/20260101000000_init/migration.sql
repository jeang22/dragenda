-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "AvaliacaoChannel" AS ENUM ('email', 'whatsapp');

-- CreateEnum
CREATE TYPE "AvaliacaoWhatsAppMessageKind" AS ENUM ('text', 'template');

-- CreateEnum
CREATE TYPE "AvaliacaoSendStatus" AS ENUM ('pending', 'sending', 'sent', 'failed', 'skipped');

-- CreateEnum
CREATE TYPE "UniversalQueueTicketStatus" AS ENUM ('WAITING', 'CALLED', 'DONE', 'CANCELLED', 'HOLD');

-- CreateEnum
CREATE TYPE "PlanValidity" AS ENUM ('MONTHLY', 'QUARTERLY', 'SEMIANNUAL', 'ANNUAL');

-- CreateTable
CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "document" TEXT NOT NULL,
    "segment" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "address" TEXT,
    "city" TEXT,
    "metadata" JSONB,
    "phone" TEXT,
    "plan" TEXT,
    "state" TEXT,
    "zipCode" TEXT,
    "saasPlanId" TEXT,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT,
    "role" TEXT NOT NULL,
    "company_id" TEXT,
    "photo_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "module" TEXT DEFAULT 'unknown',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "force_password_change" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "details" JSONB,
    "companyId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "corporateName" TEXT,
    "cnpj" TEXT,
    "address" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "phoneNorm" TEXT,
    "emailNorm" TEXT,
    "passwordHash" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Totem" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "deviceId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'offline',
    "companyId" TEXT NOT NULL,
    "ownerUserId" TEXT,
    "orientation" TEXT NOT NULL DEFAULT 'landscape',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastUpdate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "slug" TEXT,
    "activationCode" TEXT,

    CONSTRAINT "Totem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TotemConfig" (
    "id" TEXT NOT NULL,
    "totemId" TEXT NOT NULL,
    "primaryColor" TEXT NOT NULL DEFAULT '#6366f1',
    "secondaryColor" TEXT NOT NULL DEFAULT '#8b5cf6',
    "backgroundColor" TEXT NOT NULL DEFAULT '#ffffff',
    "fontFamily" TEXT NOT NULL DEFAULT 'Inter',
    "logo" TEXT,
    "backgroundImage" TEXT,
    "backgroundVideo" TEXT,
    "idleTimeout" INTEGER NOT NULL DEFAULT 60,
    "showClock" BOOLEAN NOT NULL DEFAULT true,
    "showWeather" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "settings" JSONB,

    CONSTRAINT "TotemConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TotemPage" (
    "id" TEXT NOT NULL,
    "totemId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "config" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TotemPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PairedDevice" (
    "id" TEXT NOT NULL,
    "companyId" TEXT,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "pairingCode" TEXT,
    "pairingCodeExpiresAt" TIMESTAMP(3),
    "label" TEXT,
    "panelProduct" TEXT,
    "tvSlug" TEXT,
    "totemSlug" TEXT,
    "pairedUserId" TEXT,
    "issuedAccessToken" TEXT,
    "issuedRefreshToken" TEXT,
    "lastSeenAt" TIMESTAMP(3),
    "pairedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PairedDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgendaTotemCheckIn" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "companyId" TEXT NOT NULL,
    "totemId" TEXT,
    "phone" TEXT NOT NULL,
    "serviceKey" TEXT,
    "professionalKey" TEXT,
    "universalQueueTicketId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgendaTotemCheckIn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgendaTotemBooking" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "companyId" TEXT NOT NULL,
    "totemId" TEXT,
    "phone" TEXT NOT NULL,
    "serviceKey" TEXT,
    "professionalKey" TEXT,
    "startsAt" TIMESTAMPTZ(6) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "customerName" TEXT,
    "notes" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgendaTotemBooking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgendaWaitlistEntry" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "companyId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "phone" TEXT,
    "phoneNorm" TEXT,
    "serviceKey" TEXT NOT NULL,
    "professionalKey" TEXT,
    "day" TIMESTAMPTZ(6) NOT NULL,
    "windowStartMin" INTEGER NOT NULL,
    "windowEndMin" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'WAITING',
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgendaWaitlistEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgendaTotemReview" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "companyId" TEXT NOT NULL,
    "totemId" TEXT,
    "phone" TEXT,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "redirectedToGoogle" BOOLEAN NOT NULL DEFAULT false,
    "attendanceId" TEXT,
    "bookingId" TEXT,
    "serviceKey" TEXT,
    "professionalKey" TEXT,
    "origin" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgendaTotemReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgendaWhatsAppConversation" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "companyId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "phoneNorm" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "assignedToUserId" TEXT,
    "lastMessageAt" TIMESTAMPTZ(6),
    "lastMessagePreview" TEXT,
    "lastCustomerMessageAt" TIMESTAMPTZ(6),
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgendaWhatsAppConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgendaWhatsAppMessage" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "companyId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgendaWhatsAppMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgendaDiscountCoupon" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "companyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'PERCENT',
    "percent" INTEGER,
    "maxRedemptions" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgendaDiscountCoupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgendaCouponRedemption" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "companyId" TEXT NOT NULL,
    "couponId" TEXT NOT NULL,
    "phone" TEXT,
    "attendanceId" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgendaCouponRedemption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgendaReviewInvite" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "companyId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "bookingId" TEXT,
    "phone" TEXT,
    "campaignId" TEXT,
    "usedAt" TIMESTAMPTZ(6),
    "usedReviewId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgendaReviewInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agenda_attendances" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "legacy_id" TEXT,
    "booking_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "phone" TEXT,
    "customer_name" TEXT,
    "scheduled_at" TIMESTAMPTZ(6),
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(6),
    "professional_key" TEXT,
    "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agenda_attendances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_services" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "attendance_id" UUID NOT NULL,
    "service_key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "line_type" TEXT NOT NULL DEFAULT 'extra',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_products" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "attendance_id" UUID NOT NULL,
    "product_id" UUID,
    "legacy_product_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "barber_services" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "legacy_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "duration_minutes" INTEGER NOT NULL DEFAULT 30,
    "price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "barber_services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "barber_professionals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "legacy_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "specialty" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "barber_professionals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "professional_schedules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "professional_id" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "starts_at" TIME(6) NOT NULL,
    "ends_at" TIME(6) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "professional_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_products" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "legacy_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "unit" TEXT NOT NULL DEFAULT 'un',
    "sku" TEXT,
    "barcode" TEXT,
    "supplier" TEXT,
    "used_in_services" BOOLEAN NOT NULL DEFAULT true,
    "sold_to_customer" BOOLEAN NOT NULL DEFAULT false,
    "stock_quantity" DECIMAL(14,6) NOT NULL DEFAULT 0,
    "low_stock_threshold" DECIMAL(14,6) NOT NULL DEFAULT 0,
    "average_cost" DECIMAL(12,2),
    "sale_price" DECIMAL(12,2),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_movements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "product_id" UUID NOT NULL,
    "movement_type" TEXT NOT NULL,
    "quantity" DECIMAL(14,6) NOT NULL,
    "reason" TEXT NOT NULL,
    "idempotency_key" TEXT,
    "meta" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_reservations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "product_id" UUID NOT NULL,
    "quantity" DECIMAL(14,6) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "owner_type" TEXT,
    "owner_id" TEXT,
    "expires_at" TIMESTAMPTZ(6),
    "idempotency_key" TEXT,
    "meta" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_adjustments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "product_id" UUID NOT NULL,
    "delta" DECIMAL(14,6) NOT NULL,
    "quantity_before" DECIMAL(14,6) NOT NULL,
    "quantity_after" DECIMAL(14,6) NOT NULL,
    "reason" TEXT NOT NULL,
    "idempotency_key" TEXT,
    "meta" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "avaliacao_contacts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "email_norm" TEXT,
    "phone" TEXT,
    "phone_norm" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "consent" BOOLEAN NOT NULL DEFAULT false,
    "consent_at" TIMESTAMPTZ(6),
    "consent_origin" TEXT,
    "marketing_opt_out" BOOLEAN NOT NULL DEFAULT false,
    "opt_out_email" BOOLEAN NOT NULL DEFAULT false,
    "opt_out_whatsapp" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "avaliacao_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "avaliacao_campaigns" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channel" "AvaliacaoChannel" NOT NULL,
    "subject" TEXT,
    "message_text" TEXT NOT NULL,
    "public_link" TEXT,
    "wa_message_kind" "AvaliacaoWhatsAppMessageKind",
    "wa_template_name" TEXT,
    "wa_template_lang" TEXT,
    "wa_template_vars" JSONB,
    "filters" JSONB,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attachments" JSONB,

    CONSTRAINT "avaliacao_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "avaliacao_sends" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "campaign_id" UUID,
    "contact_id" UUID,
    "channel" "AvaliacaoChannel" NOT NULL,
    "provider" TEXT,
    "to_email" TEXT,
    "to_phone" TEXT,
    "status" "AvaliacaoSendStatus" NOT NULL DEFAULT 'pending',
    "tries" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "last_attempt_at" TIMESTAMPTZ(6),
    "sent_at" TIMESTAMPTZ(6),
    "payload" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "avaliacao_sends_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UniversalQueueTicketType" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "isRoomBound" BOOLEAN NOT NULL DEFAULT false,
    "weight" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UniversalQueueTicketType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UniversalQueueTicket" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "dateKey" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "serviceSequence" INTEGER,
    "typeId" TEXT NOT NULL,
    "serviceId" TEXT,
    "roomId" TEXT,
    "totemId" TEXT,
    "status" "UniversalQueueTicketStatus" NOT NULL DEFAULT 'WAITING',
    "calledAt" TIMESTAMP(3),
    "lastCalledAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "callCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "customerName" TEXT,
    "priorityAt" TIMESTAMP(3),

    CONSTRAINT "UniversalQueueTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mercado_pago_accounts" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "access_token" TEXT NOT NULL,
    "refresh_token" TEXT,
    "public_key" TEXT NOT NULL,
    "collector_id" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mercado_pago_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'processing',
    "response_status" INTEGER,
    "response_body" JSONB,
    "locked_until" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "totem_presence" (
    "company_id" TEXT NOT NULL,
    "totem_id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL,
    "screen_on" BOOLEAN,
    "active_campaign_id" TEXT,
    "active_campaign_name" TEXT,
    "active_media_url" TEXT,
    "active_media_type" TEXT,
    "segment" TEXT,
    "app_version" TEXT,
    "last_payload_hash" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_tick_at" TIMESTAMPTZ(6),

    CONSTRAINT "totem_presence_pkey" PRIMARY KEY ("totem_id")
);

-- CreateTable
CREATE TABLE "totem_media_events" (
    "id" BIGSERIAL NOT NULL,
    "company_id" TEXT NOT NULL,
    "totem_id" TEXT NOT NULL,
    "at" TIMESTAMPTZ(6) NOT NULL,
    "kind" TEXT NOT NULL,
    "payload_hash" TEXT,
    "tick_seconds" INTEGER,
    "campaign_id" TEXT,
    "campaign_name" TEXT,
    "media_url" TEXT,
    "media_type" TEXT,
    "screen_on" BOOLEAN,
    "audio_enabled" BOOLEAN,
    "audio_volume" DOUBLE PRECISION,
    "segment" TEXT,
    "app_version" TEXT,

    CONSTRAINT "totem_media_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "totem_device_refresh_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "totem_id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "jti" TEXT NOT NULL,
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "replaced_by_jti" TEXT,
    "last_used_at" TIMESTAMPTZ(6),

    CONSTRAINT "totem_device_refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mp_webhooks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "event_type" TEXT NOT NULL,
    "event_action" TEXT,
    "mp_payment_id" TEXT,
    "raw_payload" JSONB,
    "processed" BOOLEAN NOT NULL DEFAULT false,
    "processed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mp_webhooks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mp_oauth_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "account_id" TEXT,
    "action" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL DEFAULT true,
    "error_message" TEXT,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "request_data" JSONB,
    "response_data" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mp_oauth_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mercado_pago_account_payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "order_id" TEXT,
    "mp_payment_id" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mercado_pago_account_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SuperAdmin" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "scope" TEXT NOT NULL DEFAULT 'full',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLogin" TIMESTAMP(3),

    CONSTRAINT "SuperAdmin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plan" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "monthlyPrice" DECIMAL(10,2) NOT NULL,
    "annualPrice" DECIMAL(10,2),
    "userLimit" INTEGER,
    "branchLimit" INTEGER,
    "modules" JSONB,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "segment" TEXT NOT NULL DEFAULT 'obras',
    "validity" "PlanValidity" NOT NULL DEFAULT 'MONTHLY',
    "validityPrice" DECIMAL(10,2),

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saas_coupons" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'PERCENT',
    "percent" INTEGER NOT NULL,
    "applies_to" "PlanValidity",
    "maxRedemptions" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "starts_at" TIMESTAMP(3),
    "ends_at" TIMESTAMP(3),
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saas_coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saas_coupon_redemptions" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "coupon_id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'reserved',
    "reserved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "consumed_at" TIMESTAMP(3),
    "consumed_transaction_id" TEXT,
    "metadata" JSONB,

    CONSTRAINT "saas_coupon_redemptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "setting_key" VARCHAR(100) NOT NULL,
    "config_value" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "company_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "global_config" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL,
    "value" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "global_config_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_transactions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "transaction_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "payment_type" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "fee" DECIMAL(10,2),
    "status" TEXT NOT NULL,
    "payment_id" TEXT,
    "gateway_transaction_id" TEXT,
    "customer_name" TEXT,
    "customer_email" TEXT,
    "customer_phone" TEXT,
    "customer_document" TEXT,
    "metadata" JSONB,
    "raw_response" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mp_webhook_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "provider" TEXT NOT NULL,
    "mp_payment_id" TEXT NOT NULL,
    "company_id" TEXT,
    "external_reference" TEXT,
    "status" TEXT,
    "payload" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mp_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "request_ip" TEXT,
    "user_agent" TEXT,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_refresh_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "token_hash" TEXT NOT NULL,
    "token_payload" JSONB NOT NULL DEFAULT '{}',
    "user_id" TEXT,
    "company_id" TEXT,
    "role" TEXT,
    "module" TEXT,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "replaced_by_token_hash" TEXT,
    "last_used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "request_ip" TEXT,
    "user_agent" TEXT,

    CONSTRAINT "auth_refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_message_dedupe" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'baileys',
    "message_id" TEXT NOT NULL,
    "remote_jid" TEXT,
    "payload_hash" TEXT,
    "processed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "meta" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "whatsapp_message_dedupe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "r2_accounts" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "access_key_id" TEXT NOT NULL,
    "secret_access_key" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "public_base_url" TEXT,
    "endpoint" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "usage_count" INTEGER NOT NULL DEFAULT 0,
    "max_usage" INTEGER,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "max_storage_gb" INTEGER,
    "current_storage_bytes" BIGINT DEFAULT 0,

    CONSTRAINT "r2_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "totem_lifecycle_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" TEXT NOT NULL,
    "totem_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" TEXT,
    "user_name" TEXT,
    "role" TEXT,
    "request_ip" TEXT,
    "payload" JSONB,

    CONSTRAINT "totem_lifecycle_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_info" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "endereco" TEXT,
    "telefone" TEXT,
    "email" TEXT,
    "site" TEXT,
    "redesSociais" JSONB,
    "fotos" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "cep" TEXT,
    "cidade" TEXT,
    "cnpj" TEXT,
    "corDestaque" TEXT DEFAULT '#ec4899',
    "corPrimaria" TEXT DEFAULT '#6366f1',
    "corSecundaria" TEXT DEFAULT '#8b5cf6',
    "emailNotificacoes" BOOLEAN DEFAULT true,
    "estado" TEXT,
    "googleCalendarId" TEXT,
    "logo" TEXT,
    "nome" TEXT,
    "panelTheme" TEXT,

    CONSTRAINT "company_info_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Company_saasPlanId_idx" ON "Company"("saasPlanId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Customer_companyId_emailNorm_idx" ON "Customer"("companyId", "emailNorm");

-- CreateIndex
CREATE INDEX "Customer_companyId_phoneNorm_idx" ON "Customer"("companyId", "phoneNorm");

-- CreateIndex
CREATE INDEX "Customer_cnpj_idx" ON "Customer"("cnpj");

-- CreateIndex
CREATE INDEX "Customer_companyId_active_idx" ON "Customer"("companyId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "Totem_deviceId_key" ON "Totem"("deviceId");

-- CreateIndex
CREATE INDEX "Totem_companyId_idx" ON "Totem"("companyId");

-- CreateIndex
CREATE INDEX "Totem_companyId_ownerUserId_idx" ON "Totem"("companyId", "ownerUserId");

-- CreateIndex
CREATE INDEX "Totem_deviceId_idx" ON "Totem"("deviceId");

-- CreateIndex
CREATE INDEX "Totem_slug_idx" ON "Totem"("slug");

-- CreateIndex
CREATE INDEX "Totem_activationCode_idx" ON "Totem"("activationCode");

-- CreateIndex
CREATE INDEX "Totem_companyId_slug_idx" ON "Totem"("companyId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "Totem_companyId_slug_key" ON "Totem"("companyId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "TotemConfig_totemId_key" ON "TotemConfig"("totemId");

-- CreateIndex
CREATE INDEX "TotemPage_totemId_idx" ON "TotemPage"("totemId");

-- CreateIndex
CREATE INDEX "TotemPage_totemId_active_idx" ON "TotemPage"("totemId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "PairedDevice_pairingCode_key" ON "PairedDevice"("pairingCode");

-- CreateIndex
CREATE INDEX "PairedDevice_companyId_idx" ON "PairedDevice"("companyId");

-- CreateIndex
CREATE INDEX "PairedDevice_companyId_kind_idx" ON "PairedDevice"("companyId", "kind");

-- CreateIndex
CREATE INDEX "PairedDevice_pairingCode_idx" ON "PairedDevice"("pairingCode");

-- CreateIndex
CREATE INDEX "AgendaTotemCheckIn_companyId_createdAt_idx" ON "AgendaTotemCheckIn"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "AgendaTotemCheckIn_totemId_createdAt_idx" ON "AgendaTotemCheckIn"("totemId", "createdAt");

-- CreateIndex
CREATE INDEX "AgendaTotemCheckIn_universalQueueTicketId_idx" ON "AgendaTotemCheckIn"("universalQueueTicketId");

-- CreateIndex
CREATE INDEX "AgendaTotemBooking_companyId_startsAt_idx" ON "AgendaTotemBooking"("companyId", "startsAt");

-- CreateIndex
CREATE INDEX "AgendaTotemBooking_totemId_createdAt_idx" ON "AgendaTotemBooking"("totemId", "createdAt");

-- CreateIndex
CREATE INDEX "AgendaTotemBooking_companyId_createdAt_idx" ON "AgendaTotemBooking"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "AgendaWaitlistEntry_companyId_day_status_idx" ON "AgendaWaitlistEntry"("companyId", "day", "status");

-- CreateIndex
CREATE INDEX "AgendaWaitlistEntry_companyId_professionalKey_day_status_idx" ON "AgendaWaitlistEntry"("companyId", "professionalKey", "day", "status");

-- CreateIndex
CREATE INDEX "AgendaWaitlistEntry_customerId_status_idx" ON "AgendaWaitlistEntry"("customerId", "status");

-- CreateIndex
CREATE INDEX "AgendaTotemReview_companyId_createdAt_idx" ON "AgendaTotemReview"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "AgendaTotemReview_totemId_createdAt_idx" ON "AgendaTotemReview"("totemId", "createdAt");

-- CreateIndex
CREATE INDEX "AgendaTotemReview_companyId_rating_idx" ON "AgendaTotemReview"("companyId", "rating");

-- CreateIndex
CREATE INDEX "AgendaTotemReview_companyId_phone_idx" ON "AgendaTotemReview"("companyId", "phone");

-- CreateIndex
CREATE INDEX "AgendaTotemReview_companyId_attendanceId_idx" ON "AgendaTotemReview"("companyId", "attendanceId");

-- CreateIndex
CREATE INDEX "AgendaWhatsAppConversation_company_status_updated_idx" ON "AgendaWhatsAppConversation"("companyId", "status", "updatedAt");

-- CreateIndex
CREATE INDEX "AgendaWhatsAppConversation_company_last_msg_idx" ON "AgendaWhatsAppConversation"("companyId", "lastMessageAt");

-- CreateIndex
CREATE INDEX "AgendaWhatsAppConversation_assigned_status_idx" ON "AgendaWhatsAppConversation"("assignedToUserId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AgendaWhatsAppConversation_company_phone_uq" ON "AgendaWhatsAppConversation"("companyId", "phone");

-- CreateIndex
CREATE INDEX "AgendaWhatsAppMessage_conversation_created_idx" ON "AgendaWhatsAppMessage"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "AgendaWhatsAppMessage_company_created_idx" ON "AgendaWhatsAppMessage"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "AgendaDiscountCoupon_companyId_active_idx" ON "AgendaDiscountCoupon"("companyId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "AgendaDiscountCoupon_companyId_code_key" ON "AgendaDiscountCoupon"("companyId", "code");

-- CreateIndex
CREATE INDEX "AgendaCouponRedemption_companyId_createdAt_idx" ON "AgendaCouponRedemption"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "AgendaCouponRedemption_couponId_createdAt_idx" ON "AgendaCouponRedemption"("couponId", "createdAt");

-- CreateIndex
CREATE INDEX "AgendaCouponRedemption_companyId_phone_idx" ON "AgendaCouponRedemption"("companyId", "phone");

-- CreateIndex
CREATE INDEX "AgendaReviewInvite_companyId_createdAt_idx" ON "AgendaReviewInvite"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "AgendaReviewInvite_companyId_bookingId_idx" ON "AgendaReviewInvite"("companyId", "bookingId");

-- CreateIndex
CREATE INDEX "AgendaReviewInvite_companyId_phone_idx" ON "AgendaReviewInvite"("companyId", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "AgendaReviewInvite_companyId_token_key" ON "AgendaReviewInvite"("companyId", "token");

-- CreateIndex
CREATE INDEX "agenda_attendances_company_id_status_started_at_idx" ON "agenda_attendances"("company_id", "status", "started_at");

-- CreateIndex
CREATE INDEX "agenda_attendances_company_id_booking_id_idx" ON "agenda_attendances"("company_id", "booking_id");

-- CreateIndex
CREATE INDEX "agenda_attendances_company_started_idx" ON "agenda_attendances"("company_id", "started_at");

-- CreateIndex
CREATE INDEX "attendance_services_attendance_id_idx" ON "attendance_services"("attendance_id");

-- CreateIndex
CREATE INDEX "attendance_services_company_id_service_key_idx" ON "attendance_services"("company_id", "service_key");

-- CreateIndex
CREATE INDEX "attendance_products_attendance_id_idx" ON "attendance_products"("attendance_id");

-- CreateIndex
CREATE INDEX "attendance_products_company_id_product_id_idx" ON "attendance_products"("company_id", "product_id");

-- CreateIndex
CREATE INDEX "barber_services_company_id_active_idx" ON "barber_services"("company_id", "active");

-- CreateIndex
CREATE INDEX "barber_services_company_id_name_idx" ON "barber_services"("company_id", "name");

-- CreateIndex
CREATE INDEX "barber_services_company_active_name_idx" ON "barber_services"("company_id", "active", "name");

-- CreateIndex
CREATE UNIQUE INDEX "barber_services_company_id_legacy_id_key" ON "barber_services"("company_id", "legacy_id");

-- CreateIndex
CREATE INDEX "barber_professionals_company_id_active_idx" ON "barber_professionals"("company_id", "active");

-- CreateIndex
CREATE INDEX "barber_professionals_company_id_name_idx" ON "barber_professionals"("company_id", "name");

-- CreateIndex
CREATE INDEX "barber_professionals_company_active_name_idx" ON "barber_professionals"("company_id", "active", "name");

-- CreateIndex
CREATE UNIQUE INDEX "barber_professionals_company_id_legacy_id_key" ON "barber_professionals"("company_id", "legacy_id");

-- CreateIndex
CREATE INDEX "professional_schedules_company_id_professional_id_weekday_a_idx" ON "professional_schedules"("company_id", "professional_id", "weekday", "active");

-- CreateIndex
CREATE INDEX "stock_products_company_id_active_idx" ON "stock_products"("company_id", "active");

-- CreateIndex
CREATE INDEX "stock_products_company_id_sku_idx" ON "stock_products"("company_id", "sku");

-- CreateIndex
CREATE INDEX "stock_products_company_id_barcode_idx" ON "stock_products"("company_id", "barcode");

-- CreateIndex
CREATE INDEX "stock_products_company_active_name_idx" ON "stock_products"("company_id", "active", "name");

-- CreateIndex
CREATE UNIQUE INDEX "stock_products_company_id_legacy_id_key" ON "stock_products"("company_id", "legacy_id");

-- CreateIndex
CREATE INDEX "stock_movements_company_id_created_at_idx" ON "stock_movements"("company_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_movements_product_id_created_at_idx" ON "stock_movements"("product_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_movements_company_product_created_idx" ON "stock_movements"("company_id", "product_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_reservations_company_id_status_expires_at_idx" ON "stock_reservations"("company_id", "status", "expires_at");

-- CreateIndex
CREATE INDEX "stock_reservations_product_id_status_idx" ON "stock_reservations"("product_id", "status");

-- CreateIndex
CREATE INDEX "stock_adjustments_company_id_created_at_idx" ON "stock_adjustments"("company_id", "created_at");

-- CreateIndex
CREATE INDEX "avaliacao_contacts_company_idx" ON "avaliacao_contacts"("company_id");

-- CreateIndex
CREATE INDEX "avaliacao_contacts_email_norm_idx" ON "avaliacao_contacts"("email_norm");

-- CreateIndex
CREATE INDEX "avaliacao_contacts_phone_norm_idx" ON "avaliacao_contacts"("phone_norm");

-- CreateIndex
CREATE UNIQUE INDEX "avaliacao_contacts_company_email_uq" ON "avaliacao_contacts"("company_id", "email_norm");

-- CreateIndex
CREATE UNIQUE INDEX "avaliacao_contacts_company_phone_uq" ON "avaliacao_contacts"("company_id", "phone_norm");

-- CreateIndex
CREATE INDEX "avaliacao_campaigns_company_idx" ON "avaliacao_campaigns"("company_id");

-- CreateIndex
CREATE INDEX "avaliacao_campaigns_status_idx" ON "avaliacao_campaigns"("status");

-- CreateIndex
CREATE INDEX "avaliacao_campaigns_channel_idx" ON "avaliacao_campaigns"("channel");

-- CreateIndex
CREATE INDEX "avaliacao_sends_company_status_idx" ON "avaliacao_sends"("company_id", "status");

-- CreateIndex
CREATE INDEX "avaliacao_sends_campaign_idx" ON "avaliacao_sends"("campaign_id");

-- CreateIndex
CREATE INDEX "avaliacao_sends_contact_idx" ON "avaliacao_sends"("contact_id");

-- CreateIndex
CREATE INDEX "avaliacao_sends_created_at_idx" ON "avaliacao_sends"("created_at");

-- CreateIndex
CREATE INDEX "UniversalQueueTicketType_companyId_idx" ON "UniversalQueueTicketType"("companyId");

-- CreateIndex
CREATE INDEX "UniversalQueueTicketType_companyId_enabled_idx" ON "UniversalQueueTicketType"("companyId", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "UniversalQueueTicketType_companyId_code_key" ON "UniversalQueueTicketType"("companyId", "code");

-- CreateIndex
CREATE INDEX "UniversalQueueTicket_companyId_dateKey_status_idx" ON "UniversalQueueTicket"("companyId", "dateKey", "status");

-- CreateIndex
CREATE INDEX "UniversalQueueTicket_companyId_dateKey_serviceId_status_pri_idx" ON "UniversalQueueTicket"("companyId", "dateKey", "serviceId", "status", "priorityAt");

-- CreateIndex
CREATE INDEX "UniversalQueueTicket_companyId_createdAt_idx" ON "UniversalQueueTicket"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "UniversalQueueTicket_companyId_totemId_createdAt_idx" ON "UniversalQueueTicket"("companyId", "totemId", "createdAt");

-- CreateIndex
CREATE INDEX "UniversalQueueTicket_companyId_lastCalledAt_idx" ON "UniversalQueueTicket"("companyId", "lastCalledAt");

-- CreateIndex
CREATE UNIQUE INDEX "UniversalQueueTicket_companyId_dateKey_sequence_key" ON "UniversalQueueTicket"("companyId", "dateKey", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "mercado_pago_accounts_company_id_key" ON "mercado_pago_accounts"("company_id");

-- CreateIndex
CREATE INDEX "mercado_pago_accounts_company_id_idx" ON "mercado_pago_accounts"("company_id");

-- CreateIndex
CREATE INDEX "mercado_pago_accounts_active_idx" ON "mercado_pago_accounts"("active");

-- CreateIndex
CREATE INDEX "idx_mp_accounts_collector" ON "mercado_pago_accounts"("collector_id");

-- CreateIndex
CREATE INDEX "idx_mp_accounts_company" ON "mercado_pago_accounts"("company_id");

-- CreateIndex
CREATE INDEX "idx_mp_accounts_company_active" ON "mercado_pago_accounts"("company_id", "active") WHERE (active = true);

-- CreateIndex
CREATE INDEX "idempotency_keys_company_id_scope_key_status_idx" ON "idempotency_keys"("company_id", "scope", "key", "status");

-- CreateIndex
CREATE INDEX "idempotency_keys_status_locked_until_idx" ON "idempotency_keys"("status", "locked_until");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_company_id_scope_key_key" ON "idempotency_keys"("company_id", "scope", "key");

-- CreateIndex
CREATE INDEX "totem_presence_company_last_seen_idx" ON "totem_presence"("company_id", "last_seen_at");

-- CreateIndex
CREATE INDEX "totem_media_events_company_at_idx" ON "totem_media_events"("company_id", "at");

-- CreateIndex
CREATE INDEX "totem_media_events_totem_at_idx" ON "totem_media_events"("totem_id", "at");

-- CreateIndex
CREATE UNIQUE INDEX "ux_totem_device_refresh_tokens_jti" ON "totem_device_refresh_tokens"("jti");

-- CreateIndex
CREATE INDEX "idx_totem_device_refresh_tokens_company_device" ON "totem_device_refresh_tokens"("company_id", "device_id");

-- CreateIndex
CREATE INDEX "idx_totem_device_refresh_tokens_expires_at" ON "totem_device_refresh_tokens"("expires_at" DESC);

-- CreateIndex
CREATE INDEX "idx_mp_webhooks_created_at" ON "mp_webhooks"("created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_mp_webhooks_mp_payment_id" ON "mp_webhooks"("mp_payment_id");

-- CreateIndex
CREATE INDEX "idx_mp_webhooks_processed" ON "mp_webhooks"("processed");

-- CreateIndex
CREATE INDEX "idx_mp_oauth_logs_account" ON "mp_oauth_logs"("account_id");

-- CreateIndex
CREATE INDEX "idx_mp_oauth_logs_company" ON "mp_oauth_logs"("company_id");

-- CreateIndex
CREATE INDEX "idx_mp_oauth_logs_created_at" ON "mp_oauth_logs"("created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_mp_acc_payments_account" ON "mercado_pago_account_payments"("account_id");

-- CreateIndex
CREATE INDEX "idx_mp_acc_payments_company" ON "mercado_pago_account_payments"("company_id");

-- CreateIndex
CREATE INDEX "idx_mp_acc_payments_mp_id" ON "mercado_pago_account_payments"("mp_payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_mp_payments_company_payment_id" ON "mercado_pago_account_payments"("company_id", "mp_payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "SuperAdmin_username_key" ON "SuperAdmin"("username");

-- CreateIndex
CREATE UNIQUE INDEX "SuperAdmin_email_key" ON "SuperAdmin"("email");

-- CreateIndex
CREATE INDEX "Plan_active_idx" ON "Plan"("active");

-- CreateIndex
CREATE INDEX "Plan_visible_idx" ON "Plan"("visible");

-- CreateIndex
CREATE INDEX "Plan_segment_idx" ON "Plan"("segment");

-- CreateIndex
CREATE INDEX "Plan_segment_validity_idx" ON "Plan"("segment", "validity");

-- CreateIndex
CREATE UNIQUE INDEX "saas_coupons_code_uq" ON "saas_coupons"("code");

-- CreateIndex
CREATE INDEX "saas_coupons_active_idx" ON "saas_coupons"("active");

-- CreateIndex
CREATE INDEX "saas_coupons_applies_to_idx" ON "saas_coupons"("applies_to");

-- CreateIndex
CREATE INDEX "saas_coupon_redemptions_company_reserved_idx" ON "saas_coupon_redemptions"("company_id", "reserved_at");

-- CreateIndex
CREATE INDEX "saas_coupon_redemptions_coupon_reserved_idx" ON "saas_coupon_redemptions"("coupon_id", "reserved_at");

-- CreateIndex
CREATE UNIQUE INDEX "saas_coupon_redemptions_coupon_company_uq" ON "saas_coupon_redemptions"("coupon_id", "company_id");

-- CreateIndex
CREATE INDEX "company_settings_company_id_idx" ON "company_settings"("company_id");

-- CreateIndex
CREATE INDEX "company_settings_setting_key_idx" ON "company_settings"("setting_key");

-- CreateIndex
CREATE INDEX "idx_company_settings_value" ON "company_settings" USING GIN ("config_value");

-- CreateIndex
CREATE UNIQUE INDEX "company_settings_company_id_setting_key_key" ON "company_settings"("company_id", "setting_key");

-- CreateIndex
CREATE UNIQUE INDEX "global_config_key_key" ON "global_config"("key");

-- CreateIndex
CREATE INDEX "idx_payment_transactions_company_created_at" ON "payment_transactions"("company_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_payment_transactions_company_status" ON "payment_transactions"("company_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ux_payment_transactions_company_transaction_provider" ON "payment_transactions"("company_id", "transaction_id", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "ux_payment_transactions_provider_payment_id" ON "payment_transactions"("provider", "payment_id");

-- CreateIndex
CREATE INDEX "idx_mp_webhook_events_company" ON "mp_webhook_events"("company_id");

-- CreateIndex
CREATE INDEX "idx_mp_webhook_events_created_at" ON "mp_webhook_events"("created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "ux_mp_webhook_events_provider_payment" ON "mp_webhook_events"("provider", "mp_payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "ux_password_reset_tokens_token_hash" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "idx_password_reset_tokens_active" ON "password_reset_tokens"("user_id", "expires_at" DESC) WHERE (used_at IS NULL);

-- CreateIndex
CREATE INDEX "idx_password_reset_tokens_expires" ON "password_reset_tokens"("expires_at" DESC);

-- CreateIndex
CREATE INDEX "idx_password_reset_tokens_user_id" ON "password_reset_tokens"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "auth_refresh_tokens_token_hash_key" ON "auth_refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "idx_auth_refresh_tokens_user_id" ON "auth_refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "idx_auth_refresh_tokens_company_id" ON "auth_refresh_tokens"("company_id");

-- CreateIndex
CREATE INDEX "idx_auth_refresh_tokens_expires_at" ON "auth_refresh_tokens"("expires_at" DESC);

-- CreateIndex
CREATE INDEX "idx_auth_refresh_tokens_active" ON "auth_refresh_tokens"("expires_at" DESC) WHERE (revoked_at IS NULL);

-- CreateIndex
CREATE INDEX "whatsapp_message_dedupe_company_id_processed_at_idx" ON "whatsapp_message_dedupe"("company_id", "processed_at");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_message_dedupe_company_id_direction_provider_messa_key" ON "whatsapp_message_dedupe"("company_id", "direction", "provider", "message_id");

-- CreateIndex
CREATE INDEX "r2_accounts_active_idx" ON "r2_accounts"("active");

-- CreateIndex
CREATE INDEX "r2_accounts_priority_usage_count_idx" ON "r2_accounts"("priority", "usage_count");

-- CreateIndex
CREATE INDEX "idx_r2_accounts_active" ON "r2_accounts"("active");

-- CreateIndex
CREATE INDEX "idx_r2_accounts_priority" ON "r2_accounts"("priority", "usage_count");

-- CreateIndex
CREATE INDEX "idx_totem_lifecycle_events_company_at" ON "totem_lifecycle_events"("company_id", "at" DESC);

-- CreateIndex
CREATE INDEX "idx_totem_lifecycle_events_company_kind_at" ON "totem_lifecycle_events"("company_id", "kind", "at" DESC);

-- CreateIndex
CREATE INDEX "idx_totem_lifecycle_events_totem_at" ON "totem_lifecycle_events"("totem_id", "at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "company_info_companyId_key" ON "company_info"("companyId");

-- AddForeignKey
ALTER TABLE "Company" ADD CONSTRAINT "Company_saasPlanId_fkey" FOREIGN KEY ("saasPlanId") REFERENCES "Plan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_companyId_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Totem" ADD CONSTRAINT "Totem_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TotemConfig" ADD CONSTRAINT "TotemConfig_totemId_fkey" FOREIGN KEY ("totemId") REFERENCES "Totem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TotemPage" ADD CONSTRAINT "TotemPage_totemId_fkey" FOREIGN KEY ("totemId") REFERENCES "Totem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PairedDevice" ADD CONSTRAINT "PairedDevice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgendaTotemCheckIn" ADD CONSTRAINT "AgendaTotemCheckIn_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaTotemCheckIn" ADD CONSTRAINT "AgendaTotemCheckIn_totemId_fkey" FOREIGN KEY ("totemId") REFERENCES "Totem"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaTotemBooking" ADD CONSTRAINT "AgendaTotemBooking_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaTotemBooking" ADD CONSTRAINT "AgendaTotemBooking_totemId_fkey" FOREIGN KEY ("totemId") REFERENCES "Totem"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaWaitlistEntry" ADD CONSTRAINT "AgendaWaitlistEntry_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaWaitlistEntry" ADD CONSTRAINT "AgendaWaitlistEntry_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaTotemReview" ADD CONSTRAINT "AgendaTotemReview_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaTotemReview" ADD CONSTRAINT "AgendaTotemReview_totemId_fkey" FOREIGN KEY ("totemId") REFERENCES "Totem"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaWhatsAppConversation" ADD CONSTRAINT "AgendaWhatsAppConversation_assignedToUserId_fkey" FOREIGN KEY ("assignedToUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaWhatsAppConversation" ADD CONSTRAINT "AgendaWhatsAppConversation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaWhatsAppMessage" ADD CONSTRAINT "AgendaWhatsAppMessage_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaWhatsAppMessage" ADD CONSTRAINT "AgendaWhatsAppMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "AgendaWhatsAppConversation"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaDiscountCoupon" ADD CONSTRAINT "AgendaDiscountCoupon_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaCouponRedemption" ADD CONSTRAINT "AgendaCouponRedemption_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaCouponRedemption" ADD CONSTRAINT "AgendaCouponRedemption_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "AgendaDiscountCoupon"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AgendaReviewInvite" ADD CONSTRAINT "AgendaReviewInvite_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "attendance_services" ADD CONSTRAINT "attendance_services_attendance_id_fkey" FOREIGN KEY ("attendance_id") REFERENCES "agenda_attendances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_products" ADD CONSTRAINT "attendance_products_attendance_id_fkey" FOREIGN KEY ("attendance_id") REFERENCES "agenda_attendances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_products" ADD CONSTRAINT "attendance_products_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "stock_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "professional_schedules" ADD CONSTRAINT "professional_schedules_professional_id_fkey" FOREIGN KEY ("professional_id") REFERENCES "barber_professionals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "stock_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "stock_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_adjustments" ADD CONSTRAINT "stock_adjustments_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "stock_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "avaliacao_contacts" ADD CONSTRAINT "avaliacao_contacts_company_fk" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "avaliacao_campaigns" ADD CONSTRAINT "avaliacao_campaigns_company_fk" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "avaliacao_sends" ADD CONSTRAINT "avaliacao_sends_campaign_fk" FOREIGN KEY ("campaign_id") REFERENCES "avaliacao_campaigns"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "avaliacao_sends" ADD CONSTRAINT "avaliacao_sends_company_fk" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "avaliacao_sends" ADD CONSTRAINT "avaliacao_sends_contact_fk" FOREIGN KEY ("contact_id") REFERENCES "avaliacao_contacts"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "UniversalQueueTicketType" ADD CONSTRAINT "UniversalQueueTicketType_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UniversalQueueTicket" ADD CONSTRAINT "UniversalQueueTicket_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UniversalQueueTicket" ADD CONSTRAINT "UniversalQueueTicket_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "UniversalQueueTicketType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mercado_pago_accounts" ADD CONSTRAINT "mercado_pago_accounts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saas_coupon_redemptions" ADD CONSTRAINT "saas_coupon_redemptions_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saas_coupon_redemptions" ADD CONSTRAINT "saas_coupon_redemptions_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "saas_coupons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_info" ADD CONSTRAINT "company_info_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

