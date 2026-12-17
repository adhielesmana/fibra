ALTER TABLE "fibra_invoice_payment_notifications" ADD COLUMN "retry_limit_alert_open" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
UPDATE "fibra_invoice_payment_notifications"
SET "retry_limit_alert_open" = true
WHERE "status" = 'failed'
  AND "attempt_count" >= 5
  AND "next_attempt_at" IS NULL
  AND "delivery_error_code" IS NOT NULL;