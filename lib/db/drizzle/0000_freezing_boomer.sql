CREATE TABLE "fibra_demarcations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"city" text NOT NULL,
	"address" text,
	"latitude" numeric(10, 7),
	"longitude" numeric(10, 7),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_invoice_reminders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"actor_user_id" text NOT NULL,
	"channel" text DEFAULT 'manual' NOT NULL,
	"note" text,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_number" text NOT NULL,
	"subscription_id" uuid NOT NULL,
	"isp_organization_id" uuid NOT NULL,
	"provider_organization_id" uuid NOT NULL,
	"service_label" text NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"currency" text NOT NULL,
	"billing_start" date NOT NULL,
	"billing_end" date NOT NULL,
	"due_date" date NOT NULL,
	"status" text DEFAULT 'unpaid' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fibra_invoices_invoice_number_unique" UNIQUE("invoice_number")
);
--> statement-breakpoint
CREATE TABLE "fibra_memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" text DEFAULT 'owner' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_odp_group_demarcations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"demarcation_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_odp_group_odps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"odp_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_odp_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_odps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_organization_id" uuid NOT NULL,
	"demarcation_id" uuid NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"city" text NOT NULL,
	"address" text,
	"latitude" numeric(10, 7),
	"longitude" numeric(10, 7),
	"capacity" integer NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_ports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"odp_id" uuid NOT NULL,
	"port_number" integer NOT NULL,
	"status" text DEFAULT 'available' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_price_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_organization_id" uuid NOT NULL,
	"scope" text NOT NULL,
	"target_id" uuid NOT NULL,
	"monthly_price" numeric(12, 2) NOT NULL,
	"currency" text DEFAULT 'IDR' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"isp_organization_id" uuid NOT NULL,
	"provider_organization_id" uuid NOT NULL,
	"port_id" uuid NOT NULL,
	"monthly_price" numeric(12, 2) NOT NULL,
	"currency" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"start_date" date NOT NULL,
	"next_billing_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fibra_demarcations" ADD CONSTRAINT "fibra_demarcations_provider_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_invoice_reminders" ADD CONSTRAINT "fibra_invoice_reminders_invoice_id_fibra_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."fibra_invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_invoices" ADD CONSTRAINT "fibra_invoices_subscription_id_fibra_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."fibra_subscriptions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_invoices" ADD CONSTRAINT "fibra_invoices_isp_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("isp_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_invoices" ADD CONSTRAINT "fibra_invoices_provider_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_memberships" ADD CONSTRAINT "fibra_memberships_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_odp_group_demarcations" ADD CONSTRAINT "fibra_odp_group_demarcations_group_id_fibra_odp_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."fibra_odp_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_odp_group_demarcations" ADD CONSTRAINT "fibra_odp_group_demarcations_demarcation_id_fibra_demarcations_id_fk" FOREIGN KEY ("demarcation_id") REFERENCES "public"."fibra_demarcations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_odp_group_odps" ADD CONSTRAINT "fibra_odp_group_odps_group_id_fibra_odp_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."fibra_odp_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_odp_group_odps" ADD CONSTRAINT "fibra_odp_group_odps_odp_id_fibra_odps_id_fk" FOREIGN KEY ("odp_id") REFERENCES "public"."fibra_odps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_odp_groups" ADD CONSTRAINT "fibra_odp_groups_provider_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_odps" ADD CONSTRAINT "fibra_odps_provider_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_odps" ADD CONSTRAINT "fibra_odps_demarcation_id_fibra_demarcations_id_fk" FOREIGN KEY ("demarcation_id") REFERENCES "public"."fibra_demarcations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_ports" ADD CONSTRAINT "fibra_ports_odp_id_fibra_odps_id_fk" FOREIGN KEY ("odp_id") REFERENCES "public"."fibra_odps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_price_rules" ADD CONSTRAINT "fibra_price_rules_provider_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_subscriptions" ADD CONSTRAINT "fibra_subscriptions_isp_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("isp_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_subscriptions" ADD CONSTRAINT "fibra_subscriptions_provider_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_subscriptions" ADD CONSTRAINT "fibra_subscriptions_port_id_fibra_ports_id_fk" FOREIGN KEY ("port_id") REFERENCES "public"."fibra_ports"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fibra_demarcations_provider_idx" ON "fibra_demarcations" USING btree ("provider_organization_id");--> statement-breakpoint
CREATE INDEX "fibra_invoice_reminders_invoice_idx" ON "fibra_invoice_reminders" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "fibra_invoices_isp_idx" ON "fibra_invoices" USING btree ("isp_organization_id");--> statement-breakpoint
CREATE INDEX "fibra_invoices_provider_idx" ON "fibra_invoices" USING btree ("provider_organization_id");--> statement-breakpoint
CREATE INDEX "fibra_invoices_due_idx" ON "fibra_invoices" USING btree ("due_date","status");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_memberships_org_user_idx" ON "fibra_memberships" USING btree ("organization_id","user_id");--> statement-breakpoint
CREATE INDEX "fibra_memberships_user_idx" ON "fibra_memberships" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_group_demarcation_pair_idx" ON "fibra_odp_group_demarcations" USING btree ("group_id","demarcation_id");--> statement-breakpoint
CREATE INDEX "fibra_group_demarcations_demarcation_idx" ON "fibra_odp_group_demarcations" USING btree ("demarcation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_group_odp_pair_idx" ON "fibra_odp_group_odps" USING btree ("group_id","odp_id");--> statement-breakpoint
CREATE INDEX "fibra_group_odps_odp_idx" ON "fibra_odp_group_odps" USING btree ("odp_id");--> statement-breakpoint
CREATE INDEX "fibra_odp_groups_provider_idx" ON "fibra_odp_groups" USING btree ("provider_organization_id");--> statement-breakpoint
CREATE INDEX "fibra_odps_provider_idx" ON "fibra_odps" USING btree ("provider_organization_id");--> statement-breakpoint
CREATE INDEX "fibra_odps_demarcation_idx" ON "fibra_odps" USING btree ("demarcation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_ports_odp_number_idx" ON "fibra_ports" USING btree ("odp_id","port_number");--> statement-breakpoint
CREATE INDEX "fibra_ports_status_idx" ON "fibra_ports" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_price_rules_scope_target_idx" ON "fibra_price_rules" USING btree ("scope","target_id");--> statement-breakpoint
CREATE INDEX "fibra_price_rules_provider_idx" ON "fibra_price_rules" USING btree ("provider_organization_id");--> statement-breakpoint
CREATE INDEX "fibra_subscriptions_isp_idx" ON "fibra_subscriptions" USING btree ("isp_organization_id");--> statement-breakpoint
CREATE INDEX "fibra_subscriptions_provider_idx" ON "fibra_subscriptions" USING btree ("provider_organization_id");--> statement-breakpoint
CREATE INDEX "fibra_subscriptions_port_idx" ON "fibra_subscriptions" USING btree ("port_id");