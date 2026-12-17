ALTER TABLE "fibra_invoices" ADD COLUMN "payment_mode" text DEFAULT 'fibra_managed' NOT NULL;--> statement-breakpoint
ALTER TABLE "fibra_invoices" ADD COLUMN "payment_bank_name" text;--> statement-breakpoint
ALTER TABLE "fibra_invoices" ADD COLUMN "payment_account_name" text;--> statement-breakpoint
ALTER TABLE "fibra_invoices" ADD COLUMN "payment_account_number" text;