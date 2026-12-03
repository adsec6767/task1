-- TASKSIO platform foundation migration (additive, non-destructive)
DO $$ BEGIN
  CREATE TYPE "public"."domain_status" AS ENUM('pending', 'verified', 'disabled');
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."earning_status" AS ENUM('pending', 'approved', 'reversed');
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
ALTER TYPE "public"."offer_status" ADD VALUE IF NOT EXISTS 'rejected';
--> statement-breakpoint
ALTER TYPE "public"."offer_status" ADD VALUE IF NOT EXISTS 'archived';
--> statement-breakpoint
ALTER TYPE "public"."ticket_status" ADD VALUE IF NOT EXISTS 'in_progress';
--> statement-breakpoint
ALTER TYPE "public"."ticket_status" ADD VALUE IF NOT EXISTS 'waiting_user';
--> statement-breakpoint

ALTER TABLE "offers" ADD COLUMN IF NOT EXISTS "postback_secret" varchar(64) NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN IF NOT EXISTS "rejection_reason" text;
--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN IF NOT EXISTS "auto_approve" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN IF NOT EXISTS "archived_at" timestamp with time zone;
--> statement-breakpoint
UPDATE "offers" SET "postback_secret" = replace(gen_random_uuid()::text, '-', '') WHERE "postback_secret" = '';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "offers_status_idx" ON "offers" USING btree ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "offers_created_idx" ON "offers" USING btree ("created_by_id");
--> statement-breakpoint

ALTER TABLE "offer_assignments" ADD COLUMN IF NOT EXISTS "cutback_click_fixed" numeric(14,2) NOT NULL DEFAULT '0';
--> statement-breakpoint
ALTER TABLE "offer_assignments" ADD COLUMN IF NOT EXISTS "cutback_conv_fixed" numeric(14,2) NOT NULL DEFAULT '0';
--> statement-breakpoint
ALTER TABLE "offer_assignments" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone NOT NULL DEFAULT now();
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "assign_user_idx" ON "offer_assignments" USING btree ("user_id");
--> statement-breakpoint

ALTER TABLE "short_links" ALTER COLUMN "code" TYPE varchar(24);
--> statement-breakpoint
ALTER TABLE "short_links" ADD COLUMN IF NOT EXISTS "title" varchar(160);
--> statement-breakpoint
ALTER TABLE "short_links" ADD COLUMN IF NOT EXISTS "click_count" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "short_links" ADD COLUMN IF NOT EXISTS "unique_click_count" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "short_links" ADD COLUMN IF NOT EXISTS "last_click_at" timestamp with time zone;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "short_code_global_uq" ON "short_links" USING btree ("code");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "short_user_idx" ON "short_links" USING btree ("user_id");
--> statement-breakpoint

ALTER TABLE "clicks" ADD COLUMN IF NOT EXISTS "short_link_id" uuid;
--> statement-breakpoint
ALTER TABLE "clicks" ADD COLUMN IF NOT EXISTS "visitor_hash" varchar(64);
--> statement-breakpoint
ALTER TABLE "clicks" ADD COLUMN IF NOT EXISTS "country" varchar(2);
--> statement-breakpoint
ALTER TABLE "clicks" ADD COLUMN IF NOT EXISTS "device" varchar(20);
--> statement-breakpoint
ALTER TABLE "clicks" ADD COLUMN IF NOT EXISTS "referrer" text;
--> statement-breakpoint
ALTER TABLE "clicks" ADD COLUMN IF NOT EXISTS "destination_snapshot" text;
--> statement-breakpoint
ALTER TABLE "clicks" ADD COLUMN IF NOT EXISTS "is_unique" boolean NOT NULL DEFAULT true;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "clicks_created_idx" ON "clicks" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "clicks_link_idx" ON "clicks" USING btree ("short_link_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "clicks_visitor_idx" ON "clicks" USING btree ("visitor_hash");
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "clicks" ADD CONSTRAINT "clicks_short_link_id_short_links_id_fk" FOREIGN KEY ("short_link_id") REFERENCES "public"."short_links"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

ALTER TABLE "conversions" ADD COLUMN IF NOT EXISTS "country" varchar(2);
--> statement-breakpoint
ALTER TABLE "conversions" ADD COLUMN IF NOT EXISTS "device" varchar(20);
--> statement-breakpoint
ALTER TABLE "conversions" ADD COLUMN IF NOT EXISTS "approved_by_id" uuid;
--> statement-breakpoint
ALTER TABLE "conversions" ADD COLUMN IF NOT EXISTS "rejection_reason" text;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "conv_click_uq" ON "conversions" USING btree ("click_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conv_created_idx" ON "conversions" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conv_status_idx" ON "conversions" USING btree ("status");
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "conversions" ADD CONSTRAINT "conversions_approved_by_id_users_id_fk" FOREIGN KEY ("approved_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

ALTER TABLE "withdrawals" ADD COLUMN IF NOT EXISTS "rejection_reason" text;
--> statement-breakpoint
ALTER TABLE "withdrawals" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone NOT NULL DEFAULT now();
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "wd_status_idx" ON "withdrawals" USING btree ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "wd_created_idx" ON "withdrawals" USING btree ("requested_at");
--> statement-breakpoint

ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "direction" varchar(10) NOT NULL DEFAULT 'credit';
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "status" varchar(20) NOT NULL DEFAULT 'completed';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payments_user_idx" ON "payments" USING btree ("user_id");
--> statement-breakpoint

ALTER TABLE "support_tickets" ADD COLUMN IF NOT EXISTS "assigned_to_id" uuid;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD COLUMN IF NOT EXISTS "last_message_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD COLUMN IF NOT EXISTS "closed_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone NOT NULL DEFAULT now();
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ticket_user_idx" ON "support_tickets" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ticket_status_idx" ON "support_tickets" USING btree ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ticket_assigned_idx" ON "support_tickets" USING btree ("assigned_to_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ticket_created_idx" ON "support_tickets" USING btree ("created_at");
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_assigned_to_id_users_id_fk" FOREIGN KEY ("assigned_to_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

ALTER TABLE "support_messages" ADD COLUMN IF NOT EXISTS "is_internal" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "msg_ticket_idx" ON "support_messages" USING btree ("ticket_id");
--> statement-breakpoint

ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "read_at" timestamp with time zone;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notif_user_idx" ON "notifications" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notif_read_idx" ON "notifications" USING btree ("read_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notif_created_idx" ON "notifications" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_created_idx" ON "audit_logs" USING btree ("created_at");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "domains" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "host" varchar(120) NOT NULL,
  "base_url" varchar(190) NOT NULL,
  "status" "domain_status" DEFAULT 'pending' NOT NULL,
  "is_primary" boolean DEFAULT false NOT NULL,
  "created_by_id" uuid,
  "verified_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "domains_host_uq" ON "domains" USING btree ("host");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "domains_status_idx" ON "domains" USING btree ("status");
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "domains" ADD CONSTRAINT "domains_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "support_settings" (
  "id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
  "email" varchar(190),
  "whatsapp" varchar(40),
  "telegram" varchar(120),
  "availability" varchar(190),
  "instructions" text,
  "updated_by_id" uuid,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "support_settings" ADD CONSTRAINT "support_settings_updated_by_id_users_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "platform_settings" (
  "id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
  "platform_name" varchar(120) DEFAULT 'TASKSIO' NOT NULL,
  "currency" varchar(3) DEFAULT 'INR' NOT NULL,
  "min_withdrawal" numeric(14,2) DEFAULT '500.00' NOT NULL,
  "announcement" text,
  "updated_by_id" uuid,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_updated_by_id_users_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "payout_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "offer_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "old_payout" numeric(14,2),
  "new_payout" numeric(14,2) NOT NULL,
  "old_max_downstream" numeric(14,2),
  "new_max_downstream" numeric(14,2) NOT NULL,
  "actor_id" uuid,
  "reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payout_hist_offer_idx" ON "payout_history" USING btree ("offer_id");
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payout_history" ADD CONSTRAINT "payout_history_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payout_history" ADD CONSTRAINT "payout_history_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payout_history" ADD CONSTRAINT "payout_history_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "cutback_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "offer_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "click_pct" numeric(5,2) NOT NULL,
  "conv_pct" numeric(5,2) NOT NULL,
  "click_fixed" numeric(14,2) NOT NULL,
  "conv_fixed" numeric(14,2) NOT NULL,
  "actor_id" uuid,
  "reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cutback_hist_offer_idx" ON "cutback_history" USING btree ("offer_id");
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "cutback_history" ADD CONSTRAINT "cutback_history_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "cutback_history" ADD CONSTRAINT "cutback_history_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "cutback_history" ADD CONSTRAINT "cutback_history_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "short_link_destinations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "short_link_id" uuid NOT NULL,
  "old_destination" text NOT NULL,
  "new_destination" text NOT NULL,
  "actor_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "dest_hist_link_idx" ON "short_link_destinations" USING btree ("short_link_id");
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "short_link_destinations" ADD CONSTRAINT "short_link_destinations_short_link_id_short_links_id_fk" FOREIGN KEY ("short_link_id") REFERENCES "public"."short_links"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "short_link_destinations" ADD CONSTRAINT "short_link_destinations_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "postback_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "offer_id" uuid,
  "click_id" uuid,
  "tx_id" varchar(120),
  "ip" varchar(64),
  "raw_query" jsonb,
  "status" varchar(20) NOT NULL,
  "message" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "postback_offer_idx" ON "postback_logs" USING btree ("offer_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "postback_created_idx" ON "postback_logs" USING btree ("created_at");
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "postback_logs" ADD CONSTRAINT "postback_logs_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "postback_logs" ADD CONSTRAINT "postback_logs_click_id_clicks_id_fk" FOREIGN KEY ("click_id") REFERENCES "public"."clicks"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "earnings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "conversion_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "amount" numeric(14,2) NOT NULL,
  "currency" varchar(3) NOT NULL,
  "status" "earning_status" DEFAULT 'pending' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "approved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "earnings_conv_user_uq" ON "earnings" USING btree ("conversion_id","user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "earnings_user_idx" ON "earnings" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "earnings_status_idx" ON "earnings" USING btree ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "earnings_created_idx" ON "earnings" USING btree ("created_at");
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "earnings" ADD CONSTRAINT "earnings_conversion_id_conversions_id_fk" FOREIGN KEY ("conversion_id") REFERENCES "public"."conversions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "earnings" ADD CONSTRAINT "earnings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "transactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "type" varchar(40) NOT NULL,
  "direction" varchar(10) NOT NULL,
  "amount" numeric(14,2) NOT NULL,
  "currency" varchar(3) NOT NULL,
  "status" varchar(20) DEFAULT 'completed' NOT NULL,
  "reference_type" varchar(40),
  "reference_id" varchar(120),
  "idempotency_key" varchar(190),
  "note" text,
  "created_by_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tx_user_idx" ON "transactions" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tx_created_idx" ON "transactions" USING btree ("created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "transactions_idempotency_uq" ON "transactions" USING btree ("idempotency_key");
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "transactions" ADD CONSTRAINT "transactions_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "support_attachments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "ticket_id" uuid NOT NULL,
  "message_id" uuid,
  "uploaded_by_id" uuid NOT NULL,
  "file_name" varchar(255) NOT NULL,
  "mime_type" varchar(120) NOT NULL,
  "size" integer NOT NULL,
  "storage_key" varchar(255) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "attach_ticket_idx" ON "support_attachments" USING btree ("ticket_id");
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "support_attachments" ADD CONSTRAINT "support_attachments_ticket_id_support_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."support_tickets"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "support_attachments" ADD CONSTRAINT "support_attachments_message_id_support_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."support_messages"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "support_attachments" ADD CONSTRAINT "support_attachments_uploaded_by_id_users_id_fk" FOREIGN KEY ("uploaded_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

INSERT INTO "support_settings" ("id", "email", "whatsapp", "telegram", "availability", "instructions")
VALUES (1, 'support@tasksio.com', '+91 98765 43210', '@tasksio', 'Mon-Fri, 10AM - 6PM IST', 'Create a ticket and our team will respond as soon as possible.')
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "platform_settings" ("id", "platform_name", "currency", "min_withdrawal")
VALUES (1, 'TASKSIO', 'INR', '500.00')
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "domains" ("host", "base_url", "status", "is_primary", "verified_at")
VALUES ('localhost:3000', 'http://localhost:3000', 'verified', true, now())
ON CONFLICT ("host") DO NOTHING;
