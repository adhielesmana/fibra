CREATE TABLE "fibra_platform_payment_settings" (
	"id" text PRIMARY KEY DEFAULT 'global' NOT NULL,
	"bank_name" text,
	"bank_account_name" text,
	"bank_account_number" text,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_workspace_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"token_hash" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"invited_by_user_id" text NOT NULL,
	"accepted_by_user_id" text,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fibra_workspace_invitations_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "fibra_invoice_payment_claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"payer_organization_id" uuid NOT NULL,
	"payment_mode" text NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"currency" text NOT NULL,
	"bank_reference" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"submitted_by_user_id" text NOT NULL,
	"reviewed_by_user_id" text,
	"review_note" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "fibra_invoice_reminders" ALTER COLUMN "actor_user_id" SET DEFAULT 'fibra-system';--> statement-breakpoint
ALTER TABLE "fibra_invoice_reminders" ALTER COLUMN "sent_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "fibra_invoice_reminders" ADD COLUMN "delivery_status" text DEFAULT 'recorded' NOT NULL;--> statement-breakpoint
ALTER TABLE "fibra_invoice_reminders" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "fibra_invoice_reminders" ADD COLUMN "attempt_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "fibra_invoice_reminders" ADD COLUMN "last_attempt_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fibra_invoice_reminders" ADD COLUMN "next_attempt_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fibra_invoice_reminders" ADD COLUMN "delivery_error_code" text;--> statement-breakpoint
ALTER TABLE "fibra_invoice_reminders" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "fibra_invoices" ADD COLUMN "payment_mode" text DEFAULT 'fibra_managed' NOT NULL;--> statement-breakpoint
ALTER TABLE "fibra_invoices" ADD COLUMN "payment_bank_name" text;--> statement-breakpoint
ALTER TABLE "fibra_invoices" ADD COLUMN "payment_account_name" text;--> statement-breakpoint
ALTER TABLE "fibra_invoices" ADD COLUMN "payment_account_number" text;--> statement-breakpoint
ALTER TABLE "fibra_provider_settings" ADD COLUMN "payment_mode" text DEFAULT 'fibra_managed' NOT NULL;--> statement-breakpoint
ALTER TABLE "fibra_provider_settings" ADD COLUMN "bank_name" text;--> statement-breakpoint
ALTER TABLE "fibra_provider_settings" ADD COLUMN "bank_account_name" text;--> statement-breakpoint
ALTER TABLE "fibra_provider_settings" ADD COLUMN "bank_account_number" text;--> statement-breakpoint
ALTER TABLE "fibra_workspace_invitations" ADD CONSTRAINT "fibra_workspace_invitations_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_invoice_payment_claims" ADD CONSTRAINT "fibra_invoice_payment_claims_invoice_id_fibra_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."fibra_invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_invoice_payment_claims" ADD CONSTRAINT "fibra_invoice_payment_claims_payer_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("payer_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_workspace_invites_pending_email_idx" ON "fibra_workspace_invitations" USING btree ("organization_id",lower("email")) WHERE "fibra_workspace_invitations"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "fibra_workspace_invites_org_idx" ON "fibra_workspace_invitations" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "fibra_workspace_invites_expiry_idx" ON "fibra_workspace_invitations" USING btree ("status","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_invoice_payment_claim_pending_idx" ON "fibra_invoice_payment_claims" USING btree ("invoice_id") WHERE "fibra_invoice_payment_claims"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "fibra_invoice_payment_claim_org_idx" ON "fibra_invoice_payment_claims" USING btree ("payer_organization_id","submitted_at");--> statement-breakpoint
CREATE INDEX "fibra_invoice_payment_claim_status_idx" ON "fibra_invoice_payment_claims" USING btree ("status","submitted_at");--> statement-breakpoint
CREATE INDEX "fibra_invoice_reminders_delivery_idx" ON "fibra_invoice_reminders" USING btree ("delivery_status","next_attempt_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_invoice_reminders_idempotency_idx" ON "fibra_invoice_reminders" USING btree ("idempotency_key");