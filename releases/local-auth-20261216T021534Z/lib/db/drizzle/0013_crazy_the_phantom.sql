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
ALTER TABLE "fibra_invoice_payment_notification_attempts" ADD CONSTRAINT "fibra_invoice_payment_notification_attempts_notification_id_fibra_invoice_payment_notifications_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."fibra_invoice_payment_notifications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_invoice_payment_notification_attempt_number_idx" ON "fibra_invoice_payment_notification_attempts" USING btree ("notification_id","attempt_number");--> statement-breakpoint
CREATE INDEX "fibra_invoice_payment_notification_attempt_history_idx" ON "fibra_invoice_payment_notification_attempts" USING btree ("notification_id","attempted_at");