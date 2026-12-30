CREATE TABLE "prospect_duplicate_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"seller_user_id" text NOT NULL,
	"branch_id" uuid,
	"existing_prospect_id" uuid NOT NULL,
	"phone" varchar(30) NOT NULL,
	"phone_normalized" varchar(20) NOT NULL,
	"status" "prospect_exception_status" DEFAULT 'pending' NOT NULL,
	"decided_by_user_id" text,
	"decided_at" timestamp with time zone,
	"used_at" timestamp with time zone,
	"used_prospect_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "prospect_duplicate_requests" ADD CONSTRAINT "prospect_duplicate_requests_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospect_duplicate_requests" ADD CONSTRAINT "prospect_duplicate_requests_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospect_duplicate_requests" ADD CONSTRAINT "prospect_duplicate_requests_tenant_seller_fk" FOREIGN KEY ("tenant_id","seller_user_id") REFERENCES "public"."memberships"("tenant_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospect_duplicate_requests" ADD CONSTRAINT "prospect_duplicate_requests_tenant_branch_fk" FOREIGN KEY ("tenant_id","branch_id") REFERENCES "public"."branches"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospect_duplicate_requests" ADD CONSTRAINT "prospect_duplicate_requests_tenant_existing_fk" FOREIGN KEY ("tenant_id","existing_prospect_id") REFERENCES "public"."prospects"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospect_duplicate_requests" ADD CONSTRAINT "prospect_duplicate_requests_tenant_used_fk" FOREIGN KEY ("tenant_id","used_prospect_id") REFERENCES "public"."prospects"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "prospect_duplicate_requests_one_open_unique" ON "prospect_duplicate_requests" USING btree ("tenant_id","seller_user_id","phone_normalized") WHERE "prospect_duplicate_requests"."status" in ('pending', 'approved');--> statement-breakpoint
CREATE INDEX "prospect_duplicate_requests_tenant_status_idx" ON "prospect_duplicate_requests" USING btree ("tenant_id","status","created_at");