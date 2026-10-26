ALTER TABLE "sessions" ADD COLUMN "last_active_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "whatsapp_phone" varchar(30);--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "lost_reason" text;--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "lost_at" timestamp with time zone;