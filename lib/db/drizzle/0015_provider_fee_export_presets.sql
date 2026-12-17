CREATE TABLE "fibra_provider_fee_export_presets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"provider_organization_id" uuid,
	"from_date" text,
	"to_date" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fibra_provider_fee_export_presets" ADD CONSTRAINT "fibra_provider_fee_export_presets_provider_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_provider_fee_export_presets_name_idx" ON "fibra_provider_fee_export_presets" USING btree ("name");