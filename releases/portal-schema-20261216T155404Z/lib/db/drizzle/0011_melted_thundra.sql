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
ALTER TABLE "fibra_provider_fee_disputes" ADD CONSTRAINT "fibra_provider_fee_disputes_receivable_id_fibra_provider_fee_receivables_id_fk" FOREIGN KEY ("receivable_id") REFERENCES "public"."fibra_provider_fee_receivables"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_provider_fee_dispute_pending_idx" ON "fibra_provider_fee_disputes" USING btree ("receivable_id") WHERE "fibra_provider_fee_disputes"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "fibra_provider_fee_dispute_receivable_idx" ON "fibra_provider_fee_disputes" USING btree ("receivable_id","submitted_at");--> statement-breakpoint
CREATE INDEX "fibra_provider_fee_dispute_status_idx" ON "fibra_provider_fee_disputes" USING btree ("status","submitted_at");