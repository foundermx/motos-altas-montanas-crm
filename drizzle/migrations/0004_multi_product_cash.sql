CREATE TABLE "prospect_products" (
	"tenant_id" uuid NOT NULL,
	"prospect_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prospect_products_prospect_id_product_id_pk" PRIMARY KEY("prospect_id","product_id")
);
--> statement-breakpoint
ALTER TABLE "prospect_products" ADD CONSTRAINT "prospect_products_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospect_products" ADD CONSTRAINT "prospect_products_tenant_prospect_fk" FOREIGN KEY ("tenant_id","prospect_id") REFERENCES "public"."prospects"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospect_products" ADD CONSTRAINT "prospect_products_tenant_product_fk" FOREIGN KEY ("tenant_id","product_id") REFERENCES "public"."products"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "prospect_products_tenant_product_idx" ON "prospect_products" USING btree ("tenant_id","product_id");--> statement-breakpoint
-- Backfill: every existing prospect gets its current principal moto as the single line (1 unit).
INSERT INTO "prospect_products" ("tenant_id", "prospect_id", "product_id", "quantity", "position")
SELECT "tenant_id", "id", "product_id", 1, 0 FROM "prospects" WHERE "product_id" IS NOT NULL;
