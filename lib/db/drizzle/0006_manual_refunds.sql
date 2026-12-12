CREATE TABLE "fibra_invoice_refunds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_payment_claim_id" uuid NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"currency" text NOT NULL DEFAULT 'IDR',
	"bank_reference" text NOT NULL,
	"note" text,
	"refunded_by_user_id" text NOT NULL,
	"refunded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fibra_invoice_refunds" ADD CONSTRAINT "fibra_invoice_refunds_invoice_payment_claim_id_fibra_invoice_payment_claims_id_fk" FOREIGN KEY ("invoice_payment_claim_id") REFERENCES "public"."fibra_invoice_payment_claims"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "fibra_invoice_refunds_claim_idx" ON "fibra_invoice_refunds" USING btree ("invoice_payment_claim_id");
