CREATE EXTENSION IF NOT EXISTS postgis;
--> statement-breakpoint
CREATE TABLE "fibra_installation_proofs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"proof_type" text DEFAULT 'installation' NOT NULL,
	"photo_url" text,
	"opm_dbm" numeric(6, 2),
	"captured_latitude" numeric(10, 7),
	"captured_longitude" numeric(10, 7),
	"note" text,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_order_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"actor_user_id" text NOT NULL,
	"action" text NOT NULL,
	"from_status" text,
	"to_status" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"circuit_id" text NOT NULL,
	"isp_organization_id" uuid NOT NULL,
	"provider_organization_id" uuid NOT NULL,
	"odp_id" uuid NOT NULL,
	"port_id" uuid NOT NULL,
	"status" text DEFAULT 'PORT_RESERVED' NOT NULL,
	"customer_name" text,
	"customer_address" text,
	"customer_latitude" numeric(10, 7),
	"customer_longitude" numeric(10, 7),
	"drop_distance_meters" numeric(8, 2),
	"ont_sn" text,
	"ont_mac" text,
	"wan_mode" text,
	"svlan" integer,
	"cvlan" integer,
	"monthly_price" numeric(12, 2) NOT NULL,
	"currency" text NOT NULL,
	"reservation_expires_at" timestamp with time zone,
	"activated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_wallet_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"order_id" uuid,
	"type" text NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"balance_after" numeric(14, 2) NOT NULL,
	"note" text,
	"actor_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fibra_ports" ALTER COLUMN "status" SET DEFAULT 'IDLE';--> statement-breakpoint
UPDATE "fibra_ports" SET "status" = 'IDLE' WHERE "status" = 'available';--> statement-breakpoint
UPDATE "fibra_ports" SET "status" = 'ACTIVE' WHERE "status" = 'subscribed';--> statement-breakpoint
ALTER TABLE "fibra_odps" ADD COLUMN "max_drop_meters" integer DEFAULT 200 NOT NULL;--> statement-breakpoint
ALTER TABLE "fibra_odps" ADD COLUMN "safety_buffer" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "fibra_odps" ADD COLUMN "geom" geography(Point,4326);--> statement-breakpoint
ALTER TABLE "fibra_organizations" ADD COLUMN "kyb_status" text DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "fibra_organizations" ADD COLUMN "asn" text;--> statement-breakpoint
ALTER TABLE "fibra_organizations" ADD COLUMN "license_number" text;--> statement-breakpoint
ALTER TABLE "fibra_organizations" ADD COLUMN "wallet_balance" numeric(14, 2) DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "fibra_ports" ADD COLUMN "reserved_by_isp_id" uuid;--> statement-breakpoint
ALTER TABLE "fibra_ports" ADD COLUMN "reservation_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fibra_installation_proofs" ADD CONSTRAINT "fibra_installation_proofs_order_id_fibra_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."fibra_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_order_events" ADD CONSTRAINT "fibra_order_events_order_id_fibra_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."fibra_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_orders" ADD CONSTRAINT "fibra_orders_isp_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("isp_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_orders" ADD CONSTRAINT "fibra_orders_provider_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_orders" ADD CONSTRAINT "fibra_orders_odp_id_fibra_odps_id_fk" FOREIGN KEY ("odp_id") REFERENCES "public"."fibra_odps"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_orders" ADD CONSTRAINT "fibra_orders_port_id_fibra_ports_id_fk" FOREIGN KEY ("port_id") REFERENCES "public"."fibra_ports"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_wallet_transactions" ADD CONSTRAINT "fibra_wallet_transactions_organization_id_fibra_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fibra_wallet_transactions" ADD CONSTRAINT "fibra_wallet_transactions_order_id_fibra_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."fibra_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fibra_installation_proofs_order_idx" ON "fibra_installation_proofs" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "fibra_order_events_order_idx" ON "fibra_order_events" USING btree ("order_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_orders_circuit_idx" ON "fibra_orders" USING btree ("circuit_id");--> statement-breakpoint
CREATE INDEX "fibra_orders_isp_idx" ON "fibra_orders" USING btree ("isp_organization_id");--> statement-breakpoint
CREATE INDEX "fibra_orders_provider_idx" ON "fibra_orders" USING btree ("provider_organization_id");--> statement-breakpoint
CREATE INDEX "fibra_orders_status_idx" ON "fibra_orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "fibra_orders_port_idx" ON "fibra_orders" USING btree ("port_id");--> statement-breakpoint
CREATE INDEX "fibra_orders_expiry_idx" ON "fibra_orders" USING btree ("reservation_expires_at");--> statement-breakpoint
CREATE INDEX "fibra_wallet_transactions_org_idx" ON "fibra_wallet_transactions" USING btree ("organization_id","created_at");--> statement-breakpoint
ALTER TABLE "fibra_ports" ADD CONSTRAINT "fibra_ports_reserved_by_isp_id_fibra_organizations_id_fk" FOREIGN KEY ("reserved_by_isp_id") REFERENCES "public"."fibra_organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fibra_ports_reservation_idx" ON "fibra_ports" USING btree ("reservation_expires_at");--> statement-breakpoint
CREATE OR REPLACE FUNCTION fibra_odps_sync_geom() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL THEN
    NEW.geom := ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326)::geography;
  ELSE
    NEW.geom := NULL;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
DROP TRIGGER IF EXISTS fibra_odps_sync_geom_trg ON fibra_odps;--> statement-breakpoint
CREATE TRIGGER fibra_odps_sync_geom_trg BEFORE INSERT OR UPDATE OF latitude, longitude ON fibra_odps FOR EACH ROW EXECUTE FUNCTION fibra_odps_sync_geom();--> statement-breakpoint
UPDATE fibra_odps SET geom = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography WHERE latitude IS NOT NULL AND longitude IS NOT NULL;
