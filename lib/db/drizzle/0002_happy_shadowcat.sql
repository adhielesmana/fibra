CREATE TABLE "fibra_business_profiles" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"legal_name" text,
	"registration_number" text,
	"tax_number" text,
	"telecom_license" text,
	"asn" text,
	"kyb_status" text DEFAULT 'draft' NOT NULL,
	"submitted_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	"reviewed_by" text,
	"review_note" text,
	"documents" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_installation_proofs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"work_order_id" uuid NOT NULL,
	"technician_user_id" text NOT NULL,
	"photo_type" text NOT NULL,
	"storage_key" text NOT NULL,
	"captured_latitude" numeric(10, 7),
	"captured_longitude" numeric(10, 7),
	"opm_dbm_value" numeric(5, 2),
	"ont_serial" text,
	"captured_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_ledger_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"order_id" uuid,
	"type" text NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"balance_after" numeric(14, 2) NOT NULL,
	"held_balance_after" numeric(14, 2) NOT NULL,
	"reference" text,
	"actor_user_id" text NOT NULL,
	"idempotency_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_order_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"actor_user_id" text NOT NULL,
	"actor_organization_id" uuid,
	"from_state" text,
	"to_state" text NOT NULL,
	"note" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"circuit_id" text NOT NULL,
	"reservation_id" uuid NOT NULL,
	"subscription_id" uuid,
	"state" text DEFAULT 'PORT_RESERVED' NOT NULL,
	"customer_address" text,
	"ont_serial" text,
	"ont_mac" text,
	"access_mode" text,
	"handover_pop" text,
	"svlan" integer,
	"cvlan" integer,
	"activated_at" timestamp with time zone,
	"terminated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fibra_orders_circuit_id_unique" UNIQUE("circuit_id")
);
--> statement-breakpoint
CREATE TABLE "fibra_provider_settings" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"provisioning_mode" text DEFAULT 'MANUAL_NOC' NOT NULL,
	"olt_vendor" text,
	"max_drop_meters" integer DEFAULT 200 NOT NULL,
	"reservation_ttl_hours" integer DEFAULT 48 NOT NULL,
	"capacity_buffer" integer DEFAULT 0 NOT NULL,
	"platform_commission_bps" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"port_id" uuid NOT NULL,
	"isp_organization_id" uuid NOT NULL,
	"provider_organization_id" uuid NOT NULL,
	"status" text DEFAULT 'reserved' NOT NULL,
	"monthly_price" numeric(12, 2) NOT NULL,
	"currency" text DEFAULT 'IDR' NOT NULL,
	"customer_latitude" numeric(10, 7),
	"customer_longitude" numeric(10, 7),
	"customer_label" text,
	"drop_distance_meters" integer,
	"expires_at" timestamp with time zone NOT NULL,
	"converted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_settlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_organization_id" uuid NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"gross_amount" numeric(14, 2) NOT NULL,
	"platform_fee" numeric(14, 2) DEFAULT 0 NOT NULL,
	"sla_penalty" numeric(14, 2) DEFAULT 0 NOT NULL,
	"net_amount" numeric(14, 2) NOT NULL,
	"currency" text DEFAULT 'IDR' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"released_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_ticket_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"author_user_id" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_number" text NOT NULL,
	"order_id" uuid NOT NULL,
	"opened_by_organization_id" uuid NOT NULL,
	"provider_organization_id" uuid NOT NULL,
	"severity" text DEFAULT 'P2' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"sla_deadline_at" timestamp with time zone NOT NULL,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fibra_tickets_ticket_number_unique" UNIQUE("ticket_number")
);
--> statement-breakpoint
CREATE TABLE "fibra_wallet_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"balance" numeric(14, 2) DEFAULT 0 NOT NULL,
	"held_balance" numeric(14, 2) DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'IDR' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fibra_wallet_accounts_organization_id_unique" UNIQUE("organization_id")
);
--> statement-breakpoint
CREATE TABLE "fibra_work_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"technician_user_id" text,
	"status" text DEFAULT 'unassigned' NOT NULL,
	"priority" text DEFAULT 'P2' NOT NULL,
	"sla_deadline_at" timestamp with time zone,
	"assigned_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"exception_code" text,
	"exception_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fibra_business_profiles" ADD CONSTRAINT "fibra_business_profiles_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_installation_proofs" ADD CONSTRAINT "fibra_installation_proofs_work_order_id_fibra_work_orders_id_fk" FOREIGN KEY ("work_order_id") REFERENCES "public"."fibra_work_orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_ledger_transactions" ADD CONSTRAINT "fibra_ledger_transactions_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_ledger_transactions" ADD CONSTRAINT "fibra_ledger_transactions_order_id_fibra_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."fibra_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_order_events" ADD CONSTRAINT "fibra_order_events_order_id_fibra_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."fibra_orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_order_events" ADD CONSTRAINT "fibra_order_events_actor_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("actor_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_orders" ADD CONSTRAINT "fibra_orders_reservation_id_fibra_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."fibra_reservations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_orders" ADD CONSTRAINT "fibra_orders_subscription_id_fibra_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."fibra_subscriptions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_provider_settings" ADD CONSTRAINT "fibra_provider_settings_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_reservations" ADD CONSTRAINT "fibra_reservations_port_id_fibra_ports_id_fk" FOREIGN KEY ("port_id") REFERENCES "public"."fibra_ports"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_reservations" ADD CONSTRAINT "fibra_reservations_isp_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("isp_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_reservations" ADD CONSTRAINT "fibra_reservations_provider_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_settlements" ADD CONSTRAINT "fibra_settlements_provider_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_ticket_messages" ADD CONSTRAINT "fibra_ticket_messages_ticket_id_fibra_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."fibra_tickets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_ticket_messages" ADD CONSTRAINT "fibra_ticket_messages_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_tickets" ADD CONSTRAINT "fibra_tickets_order_id_fibra_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."fibra_orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_tickets" ADD CONSTRAINT "fibra_tickets_opened_by_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("opened_by_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_tickets" ADD CONSTRAINT "fibra_tickets_provider_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_wallet_accounts" ADD CONSTRAINT "fibra_wallet_accounts_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_work_orders" ADD CONSTRAINT "fibra_work_orders_order_id_fibra_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."fibra_orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fibra_installation_proofs_work_order_idx" ON "fibra_installation_proofs" USING btree ("work_order_id");--> statement-breakpoint
CREATE INDEX "fibra_ledger_org_idx" ON "fibra_ledger_transactions" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_ledger_idempotency_idx" ON "fibra_ledger_transactions" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "fibra_order_events_order_idx" ON "fibra_order_events" USING btree ("order_id","created_at");--> statement-breakpoint
CREATE INDEX "fibra_orders_reservation_idx" ON "fibra_orders" USING btree ("reservation_id");--> statement-breakpoint
CREATE INDEX "fibra_orders_state_idx" ON "fibra_orders" USING btree ("state","updated_at");--> statement-breakpoint
CREATE INDEX "fibra_reservations_isp_idx" ON "fibra_reservations" USING btree ("isp_organization_id","created_at");--> statement-breakpoint
CREATE INDEX "fibra_reservations_provider_idx" ON "fibra_reservations" USING btree ("provider_organization_id","created_at");--> statement-breakpoint
CREATE INDEX "fibra_reservations_expiry_idx" ON "fibra_reservations" USING btree ("status","expires_at");--> statement-breakpoint
CREATE INDEX "fibra_settlements_provider_idx" ON "fibra_settlements" USING btree ("provider_organization_id","status");--> statement-breakpoint
CREATE INDEX "fibra_ticket_messages_idx" ON "fibra_ticket_messages" USING btree ("ticket_id","created_at");--> statement-breakpoint
CREATE INDEX "fibra_tickets_provider_idx" ON "fibra_tickets" USING btree ("provider_organization_id","status","sla_deadline_at");--> statement-breakpoint
CREATE INDEX "fibra_wallet_accounts_org_idx" ON "fibra_wallet_accounts" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "fibra_work_orders_assignee_idx" ON "fibra_work_orders" USING btree ("technician_user_id","status");