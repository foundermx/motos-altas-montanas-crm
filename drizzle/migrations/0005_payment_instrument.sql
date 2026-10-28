CREATE TYPE "public"."payment_instrument" AS ENUM('card', 'cash');--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "payment_instrument" "payment_instrument";--> statement-breakpoint
-- Backfill: a financed purchase is always paid by card. Cash leads pick card/cash on their next edit.
UPDATE "prospects" SET "payment_instrument" = 'card' WHERE "payment_method" = 'financed';--> statement-breakpoint
-- Approved credit ⇒ hot (ADR 012); existing leads follow the same rule as new saves.
UPDATE "prospects" SET "temperature" = 'hot'
WHERE "payment_method" = 'financed' AND "credit_status" = 'approved' AND "temperature" <> 'hot' AND "deleted_at" IS NULL;--> statement-breakpoint
-- New default retention is 3 months: tenants still on the old default (12) move to it.
UPDATE "tenants" SET "settings" = jsonb_set("settings", '{activityRetentionMonths}', '3')
WHERE "settings"->>'activityRetentionMonths' = '12';
