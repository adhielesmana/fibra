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
CREATE TABLE "fibra_platform_payment_settings" (
	"id" text PRIMARY KEY DEFAULT 'global' NOT NULL,
	"bank_name" text,
	"bank_account_name" text,
	"bank_account_number" text,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_provider_settings" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"provisioning_mode" text DEFAULT 'MANUAL_NOC' NOT NULL,
	"olt_vendor" text,
	"payment_mode" text DEFAULT 'fibra_managed' NOT NULL,
	"bank_name" text,
	"bank_account_name" text,
	"bank_account_number" text,
	"max_drop_meters" integer DEFAULT 250 NOT NULL,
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
	"bank_reference" text,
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
	"sla_paused_at" timestamp with time zone,
	"sla_paused_seconds" integer DEFAULT 0 NOT NULL,
	"assigned_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"exception_code" text,
	"exception_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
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
CREATE TABLE "fibra_workspace_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"token_hash" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"invited_by_user_id" text NOT NULL,
	"accepted_by_user_id" text,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fibra_workspace_invitations_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "fibra_invoice_payment_claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"payer_organization_id" uuid NOT NULL,
	"payment_mode" text NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"currency" text NOT NULL,
	"bank_reference" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"submitted_by_user_id" text NOT NULL,
	"reviewed_by_user_id" text,
	"review_note" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fibra_invoice_payment_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"claim_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"next_attempt_at" timestamp with time zone,
	"delivery_error_code" text,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_provider_fee_payment_claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"receivable_id" uuid NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"currency" text NOT NULL,
	"bank_reference" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"submitted_by_user_id" text NOT NULL,
	"reviewed_by_user_id" text,
	"review_note" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fibra_provider_fee_receivables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"provider_organization_id" uuid NOT NULL,
	"invoice_amount" numeric(14, 2) NOT NULL,
	"commission_bps" integer NOT NULL,
	"fee_amount" numeric(14, 2) NOT NULL,
	"currency" text NOT NULL,
	"status" text DEFAULT 'outstanding' NOT NULL,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fibra_business_profiles" ADD CONSTRAINT "fibra_business_profiles_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_ledger_transactions" ADD CONSTRAINT "fibra_ledger_transactions_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_ledger_transactions" ADD CONSTRAINT "fibra_ledger_transactions_order_id_fibra_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."fibra_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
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
ALTER TABLE "fibra_workspace_billing_contacts" ADD CONSTRAINT "fibra_workspace_billing_contacts_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_workspace_invitations" ADD CONSTRAINT "fibra_workspace_invitations_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_invoice_payment_claims" ADD CONSTRAINT "fibra_invoice_payment_claims_invoice_id_fibra_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."fibra_invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_invoice_payment_claims" ADD CONSTRAINT "fibra_invoice_payment_claims_payer_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("payer_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_invoice_payment_notifications" ADD CONSTRAINT "fibra_invoice_payment_notifications_claim_id_fibra_invoice_payment_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."fibra_invoice_payment_claims"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_provider_fee_payment_claims" ADD CONSTRAINT "fibra_provider_fee_payment_claims_receivable_id_fibra_provider_fee_receivables_id_fk" FOREIGN KEY ("receivable_id") REFERENCES "public"."fibra_provider_fee_receivables"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_provider_fee_receivables" ADD CONSTRAINT "fibra_provider_fee_receivables_invoice_id_fibra_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."fibra_invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_provider_fee_receivables" ADD CONSTRAINT "fibra_provider_fee_receivables_provider_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fibra_ledger_org_idx" ON "fibra_ledger_transactions" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_ledger_idempotency_idx" ON "fibra_ledger_transactions" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "fibra_reservations_isp_idx" ON "fibra_reservations" USING btree ("isp_organization_id","created_at");--> statement-breakpoint
CREATE INDEX "fibra_reservations_provider_idx" ON "fibra_reservations" USING btree ("provider_organization_id","created_at");--> statement-breakpoint
CREATE INDEX "fibra_reservations_expiry_idx" ON "fibra_reservations" USING btree ("status","expires_at");--> statement-breakpoint
CREATE INDEX "fibra_settlements_provider_idx" ON "fibra_settlements" USING btree ("provider_organization_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_settlements_period_idx" ON "fibra_settlements" USING btree ("provider_organization_id","period_start","period_end");--> statement-breakpoint
CREATE INDEX "fibra_ticket_messages_idx" ON "fibra_ticket_messages" USING btree ("ticket_id","created_at");--> statement-breakpoint
CREATE INDEX "fibra_tickets_provider_idx" ON "fibra_tickets" USING btree ("provider_organization_id","status","sla_deadline_at");--> statement-breakpoint
CREATE INDEX "fibra_wallet_accounts_org_idx" ON "fibra_wallet_accounts" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "fibra_work_orders_assignee_idx" ON "fibra_work_orders" USING btree ("technician_user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_workspace_invites_pending_email_idx" ON "fibra_workspace_invitations" USING btree ("organization_id",lower("email")) WHERE "fibra_workspace_invitations"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "fibra_workspace_invites_org_idx" ON "fibra_workspace_invitations" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "fibra_workspace_invites_expiry_idx" ON "fibra_workspace_invitations" USING btree ("status","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_invoice_payment_claim_pending_idx" ON "fibra_invoice_payment_claims" USING btree ("invoice_id") WHERE "fibra_invoice_payment_claims"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "fibra_invoice_payment_claim_org_idx" ON "fibra_invoice_payment_claims" USING btree ("payer_organization_id","submitted_at");--> statement-breakpoint
CREATE INDEX "fibra_invoice_payment_claim_status_idx" ON "fibra_invoice_payment_claims" USING btree ("status","submitted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_invoice_payment_notification_claim_idx" ON "fibra_invoice_payment_notifications" USING btree ("claim_id");--> statement-breakpoint
CREATE INDEX "fibra_invoice_payment_notification_delivery_idx" ON "fibra_invoice_payment_notifications" USING btree ("status","next_attempt_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_provider_fee_payment_claim_pending_idx" ON "fibra_provider_fee_payment_claims" USING btree ("receivable_id") WHERE "fibra_provider_fee_payment_claims"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "fibra_provider_fee_payment_claim_receivable_idx" ON "fibra_provider_fee_payment_claims" USING btree ("receivable_id","submitted_at");--> statement-breakpoint
CREATE INDEX "fibra_provider_fee_payment_claim_status_idx" ON "fibra_provider_fee_payment_claims" USING btree ("status","submitted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_provider_fee_receivable_invoice_idx" ON "fibra_provider_fee_receivables" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "fibra_provider_fee_receivable_provider_idx" ON "fibra_provider_fee_receivables" USING btree ("provider_organization_id","status");--> statement-breakpoint
CREATE INDEX "fibra_provider_fee_receivable_status_idx" ON "fibra_provider_fee_receivables" USING btree ("status","created_at");