CREATE TABLE "fibra_invoice_payment_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"claim_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"next_attempt_at" timestamp with time zone,
	"delivery_error_code" text,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fibra_invoice_payment_notifications" ADD CONSTRAINT "fibra_invoice_payment_notifications_claim_id_fibra_invoice_payment_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."fibra_invoice_payment_claims"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_invoice_payment_notification_claim_idx" ON "fibra_invoice_payment_notifications" USING btree ("claim_id");--> statement-breakpoint
CREATE INDEX "fibra_invoice_payment_notification_delivery_idx" ON "fibra_invoice_payment_notifications" USING btree ("status","next_attempt_at");