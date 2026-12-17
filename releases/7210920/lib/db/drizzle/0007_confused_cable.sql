CREATE TABLE "fibra_provider_fee_payment_claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"receivable_id" uuid NOT NULL,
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
CREATE TABLE "fibra_provider_fee_receivables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"provider_organization_id" uuid NOT NULL,
	"invoice_amount" numeric(14, 2) NOT NULL,
	"commission_bps" integer NOT NULL,
	"fee_amount" numeric(14, 2) NOT NULL,
	"currency" text NOT NULL,
	"status" text DEFAULT 'outstanding' NOT NULL,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fibra_provider_fee_payment_claims" ADD CONSTRAINT "fibra_provider_fee_payment_claims_receivable_id_fibra_provider_fee_receivables_id_fk" FOREIGN KEY ("receivable_id") REFERENCES "public"."fibra_provider_fee_receivables"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_provider_fee_receivables" ADD CONSTRAINT "fibra_provider_fee_receivables_invoice_id_fibra_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."fibra_invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_provider_fee_receivables" ADD CONSTRAINT "fibra_provider_fee_receivables_provider_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_provider_fee_payment_claim_pending_idx" ON "fibra_provider_fee_payment_claims" USING btree ("receivable_id") WHERE "fibra_provider_fee_payment_claims"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "fibra_provider_fee_payment_claim_receivable_idx" ON "fibra_provider_fee_payment_claims" USING btree ("receivable_id","submitted_at");--> statement-breakpoint
CREATE INDEX "fibra_provider_fee_payment_claim_status_idx" ON "fibra_provider_fee_payment_claims" USING btree ("status","submitted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_provider_fee_receivable_invoice_idx" ON "fibra_provider_fee_receivables" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "fibra_provider_fee_receivable_provider_idx" ON "fibra_provider_fee_receivables" USING btree ("provider_organization_id","status");--> statement-breakpoint
CREATE INDEX "fibra_provider_fee_receivable_status_idx" ON "fibra_provider_fee_receivables" USING btree ("status","created_at");