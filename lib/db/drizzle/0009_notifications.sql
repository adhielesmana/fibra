CREATE TABLE "fibra_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"reference_type" text,
	"reference_id" text,
	"is_read" boolean NOT NULL DEFAULT false,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "fibra_notifications" ADD CONSTRAINT "fibra_notifications_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "fibra_notifications_org_idx" ON "fibra_notifications" USING btree ("organization_id","created_at");
--> statement-breakpoint
CREATE INDEX "fibra_notifications_org_unread_idx" ON "fibra_notifications" USING btree ("organization_id","is_read");
