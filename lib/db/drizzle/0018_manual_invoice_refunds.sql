CREATE TABLE "fibra_invoice_payment_refunds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"claim_id" uuid NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"currency" text NOT NULL,
	"bank_reference" text NOT NULL,
	"note" text NOT NULL,
	"recorded_by_user_id" text NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fibra_invoice_payment_refunds" ADD CONSTRAINT "fibra_invoice_payment_refunds_claim_id_fibra_invoice_payment_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."fibra_invoice_payment_claims"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fibra_invoice_payment_refund_claim_idx" ON "fibra_invoice_payment_refunds" USING btree ("claim_id","recorded_at");