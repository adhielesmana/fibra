ALTER TABLE "fibra_work_orders" ADD COLUMN "sla_paused_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fibra_work_orders" ADD COLUMN "sla_paused_seconds" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_settlements_period_idx" ON "fibra_settlements" USING btree ("provider_organization_id","period_start","period_end");