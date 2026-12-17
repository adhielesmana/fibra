CREATE TABLE "fibra_workspace_billing_contacts" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"verified_email" text,
	"pending_email" text,
	"verification_token_hash" text,
	"verification_expires_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fibra_workspace_billing_contacts_verification_token_hash_unique" UNIQUE("verification_token_hash")
);
--> statement-breakpoint
ALTER TABLE "fibra_workspace_billing_contacts" ADD CONSTRAINT "fibra_workspace_billing_contacts_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;