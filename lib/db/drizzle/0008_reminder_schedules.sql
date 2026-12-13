CREATE TABLE "fibra_invoice_reminder_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"checkpoint_name" text NOT NULL,
	"days_offset" integer NOT NULL,
	"is_enabled" boolean NOT NULL DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fibra_invoice_reminder_schedules" ADD CONSTRAINT "fibra_invoice_reminder_schedules_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_invoice_reminder_schedules_org_checkpoint_idx" ON "fibra_invoice_reminder_schedules" USING btree ("organization_id","checkpoint_name");
