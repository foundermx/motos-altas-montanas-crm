CREATE TYPE "public"."credit_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."lead_temperature" AS ENUM('cold', 'warm', 'hot');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('financed', 'cash');--> statement-breakpoint
CREATE TYPE "public"."prospect_deletion_reason" AS ENUM('manual', 'inactivity');--> statement-breakpoint
CREATE TYPE "public"."prospect_exception_status" AS ENUM('pending', 'approved', 'rejected', 'used');--> statement-breakpoint
ALTER TYPE "public"."catalog_type" ADD VALUE 'financing_company';--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"kind" varchar(40) NOT NULL,
	"title" varchar(160) NOT NULL,
	"body" text,
	"href" varchar(300),
	"dedupe_key" varchar(160),
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifications_tenant_user_dedupe_unique" UNIQUE("tenant_id","user_id","dedupe_key")
);
--> statement-breakpoint
CREATE TABLE "prospect_creation_exceptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"seller_user_id" text NOT NULL,
	"branch_id" uuid,
	"status" "prospect_exception_status" DEFAULT 'pending' NOT NULL,
	"reason" varchar(500),
	"overdue_count" integer DEFAULT 0 NOT NULL,
	"decided_by_user_id" text,
	"decided_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"used_at" timestamp with time zone,
	"used_prospect_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "prospects_tenant_phone_idx";--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "last_prospect_folio" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "folio" integer;--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "phone_normalized" varchar(20);--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "product_id" uuid;--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "temperature" "lead_temperature" DEFAULT 'cold' NOT NULL;--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "expected_purchase_date" date;--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "payment_method" "payment_method";--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "financing_company_id" uuid;--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "credit_status" "credit_status";--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "has_down_payment" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "deletion_reason" "prospect_deletion_reason";--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "deleted_by_user_id" text;--> statement-breakpoint
-- Backfill: consecutive folio per tenant in creation order, and the tenant counter.
UPDATE "prospects" p SET "folio" = n.rn
FROM (
	SELECT "id", row_number() OVER (PARTITION BY "tenant_id" ORDER BY "created_at", "id") AS rn
	FROM "prospects"
) n
WHERE p."id" = n."id";--> statement-breakpoint
UPDATE "tenants" t SET "last_prospect_folio" = coalesce(
	(SELECT max(p."folio") FROM "prospects" p WHERE p."tenant_id" = t."id"), 0
);--> statement-breakpoint
ALTER TABLE "prospects" ALTER COLUMN "folio" SET NOT NULL;--> statement-breakpoint
-- Backfill: digits-only phone, keeping the last 10 digits (same rule as normalizePhone()).
UPDATE "prospects" SET "phone_normalized" = nullif(right(regexp_replace(coalesce("phone", ''), '\D', '', 'g'), 10), '');--> statement-breakpoint
-- Backfill: one product per prospect, the primary one (else the oldest link).
UPDATE "prospects" p SET "product_id" = pp."product_id"
FROM (
	SELECT DISTINCT ON ("prospect_id") "prospect_id", "product_id"
	FROM "prospect_products"
	ORDER BY "prospect_id", "is_primary" DESC, "created_at" ASC
) pp
WHERE p."id" = pp."prospect_id";--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenant_member_fk" FOREIGN KEY ("tenant_id","user_id") REFERENCES "public"."memberships"("tenant_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospect_creation_exceptions" ADD CONSTRAINT "prospect_creation_exceptions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospect_creation_exceptions" ADD CONSTRAINT "prospect_creation_exceptions_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospect_creation_exceptions" ADD CONSTRAINT "prospect_exceptions_tenant_seller_fk" FOREIGN KEY ("tenant_id","seller_user_id") REFERENCES "public"."memberships"("tenant_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospect_creation_exceptions" ADD CONSTRAINT "prospect_exceptions_tenant_branch_fk" FOREIGN KEY ("tenant_id","branch_id") REFERENCES "public"."branches"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospect_creation_exceptions" ADD CONSTRAINT "prospect_exceptions_tenant_prospect_fk" FOREIGN KEY ("tenant_id","used_prospect_id") REFERENCES "public"."prospects"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notifications_tenant_user_created_idx" ON "notifications" USING btree ("tenant_id","user_id","created_at");--> statement-breakpoint
CREATE INDEX "prospect_exceptions_tenant_status_idx" ON "prospect_creation_exceptions" USING btree ("tenant_id","status","created_at");--> statement-breakpoint
CREATE INDEX "prospect_exceptions_tenant_seller_idx" ON "prospect_creation_exceptions" USING btree ("tenant_id","seller_user_id","status");--> statement-breakpoint
ALTER TABLE "prospects" ADD CONSTRAINT "prospects_deleted_by_user_id_users_id_fk" FOREIGN KEY ("deleted_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospects" ADD CONSTRAINT "prospects_tenant_product_fk" FOREIGN KEY ("tenant_id","product_id") REFERENCES "public"."products"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospects" ADD CONSTRAINT "prospects_tenant_financing_company_fk" FOREIGN KEY ("tenant_id","financing_company_id") REFERENCES "public"."catalog_items"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "prospects_tenant_phone_normalized_idx" ON "prospects" USING btree ("tenant_id","phone_normalized");--> statement-breakpoint
CREATE INDEX "prospects_tenant_product_idx" ON "prospects" USING btree ("tenant_id","product_id");--> statement-breakpoint
ALTER TABLE "prospects" ADD CONSTRAINT "prospects_tenant_id_folio_unique" UNIQUE("tenant_id","folio");