CREATE TABLE "fibra_workspace_billing_reminder_schedules" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"checkpoints" integer[] DEFAULT ARRAY[-3, 0, 7, 14]::integer[] NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fibra_workspace_billing_reminder_schedules" ADD CONSTRAINT "fibra_workspace_billing_reminder_schedules_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;