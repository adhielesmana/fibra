CREATE TABLE "fibra_invoice_payment_notification_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"notification_id" uuid NOT NULL,
	"attempt_number" integer NOT NULL,
	"outcome" text NOT NULL,
	"attempted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"error_code" text
);
--> statement-breakpoint
CREATE TABLE "fibra_provider_fee_disputes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"receivable_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"submitted_by_user_id" text NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_by_user_id" text,
	"resolution" text,
	"resolution_note" text,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fibra_referral_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_referral_settings" (
	"id" text PRIMARY KEY DEFAULT 'global' NOT NULL,
	"isp_reward_amount" numeric(14, 2) DEFAULT 0 NOT NULL,
	"provider_reward_amount" numeric(14, 2) DEFAULT 0 NOT NULL,
	"updated_by_user_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_referrals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"referrer_organization_id" uuid NOT NULL,
	"referred_organization_id" uuid NOT NULL,
	"referral_code" text NOT NULL,
	"reward_amount" numeric(14, 2) DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'IDR' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"first_payment_reference" text,
	"reward_ledger_transaction_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"first_payment_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fibra_wallet_topups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"currency" text DEFAULT 'IDR' NOT NULL,
	"bank_reference" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"submitted_by_user_id" text NOT NULL,
	"reviewed_by_user_id" text,
	"review_note" text,
	"ledger_transaction_id" uuid,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "fibra_invoice_payment_notifications" ADD COLUMN "retry_limit_alert_open" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fibra_invoice_payment_notification_attempts" ADD CONSTRAINT "fibra_invoice_payment_notification_attempts_notification_id_fibra_invoice_payment_notifications_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."fibra_invoice_payment_notifications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_provider_fee_disputes" ADD CONSTRAINT "fibra_provider_fee_disputes_receivable_id_fibra_provider_fee_receivables_id_fk" FOREIGN KEY ("receivable_id") REFERENCES "public"."fibra_provider_fee_receivables"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_referral_codes" ADD CONSTRAINT "fibra_referral_codes_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_referrals" ADD CONSTRAINT "fibra_referrals_referrer_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("referrer_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_referrals" ADD CONSTRAINT "fibra_referrals_referred_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("referred_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_wallet_topups" ADD CONSTRAINT "fibra_wallet_topups_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_invoice_payment_notification_attempt_number_idx" ON "fibra_invoice_payment_notification_attempts" USING btree ("notification_id","attempt_number");--> statement-breakpoint
CREATE INDEX "fibra_invoice_payment_notification_attempt_history_idx" ON "fibra_invoice_payment_notification_attempts" USING btree ("notification_id","attempted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_provider_fee_dispute_pending_idx" ON "fibra_provider_fee_disputes" USING btree ("receivable_id") WHERE "fibra_provider_fee_disputes"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "fibra_provider_fee_dispute_receivable_idx" ON "fibra_provider_fee_disputes" USING btree ("receivable_id","submitted_at");--> statement-breakpoint
CREATE INDEX "fibra_provider_fee_dispute_status_idx" ON "fibra_provider_fee_disputes" USING btree ("status","submitted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_referral_code_org_idx" ON "fibra_referral_codes" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_referral_code_value_idx" ON "fibra_referral_codes" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_referral_referred_org_idx" ON "fibra_referrals" USING btree ("referred_organization_id");--> statement-breakpoint
CREATE INDEX "fibra_referral_referrer_idx" ON "fibra_referrals" USING btree ("referrer_organization_id","created_at");--> statement-breakpoint
CREATE INDEX "fibra_referral_status_idx" ON "fibra_referrals" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_wallet_topup_org_reference_idx" ON "fibra_wallet_topups" USING btree ("organization_id","bank_reference");--> statement-breakpoint
CREATE INDEX "fibra_wallet_topup_org_idx" ON "fibra_wallet_topups" USING btree ("organization_id","submitted_at");--> statement-breakpoint
CREATE INDEX "fibra_wallet_topup_status_idx" ON "fibra_wallet_topups" USING btree ("status","submitted_at");