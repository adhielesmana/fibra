import { pool } from "@workspace/db";

async function createSchema() {
  const client = await pool.connect();
  try {
    await client.query("CREATE EXTENSION IF NOT EXISTS pgcrypto;");
    await client.query(`
      CREATE TABLE IF NOT EXISTS fibra_users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email text NOT NULL UNIQUE,
        username text NOT NULL,
        password_hash text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES fibra_users(id) ON DELETE CASCADE,
        token_hash text NOT NULL,
        expires_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_organizations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name text NOT NULL,
        kind text NOT NULL,
        kyb_status text NOT NULL DEFAULT 'pending',
        asn text,
        license_number text,
        wallet_balance numeric(14, 2) NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_memberships (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL REFERENCES fibra_organizations(id) ON DELETE CASCADE,
        user_id text NOT NULL,
        role text NOT NULL DEFAULT 'owner',
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_platform_admins (
        user_id text PRIMARY KEY,
        email text NOT NULL UNIQUE,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_platform_admin_audit (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        actor_user_id text NOT NULL,
        action text NOT NULL,
        entity text NOT NULL,
        entity_id text NOT NULL,
        changes jsonb NOT NULL DEFAULT '{}',
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_demarcations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        provider_organization_id uuid NOT NULL REFERENCES fibra_organizations(id) ON DELETE CASCADE,
        name text NOT NULL,
        code text NOT NULL,
        city text NOT NULL,
        address text,
        latitude numeric(10, 7),
        longitude numeric(10, 7),
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_odps (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        provider_organization_id uuid NOT NULL REFERENCES fibra_organizations(id) ON DELETE CASCADE,
        demarcation_id uuid NOT NULL REFERENCES fibra_demarcations(id) ON DELETE RESTRICT,
        name text NOT NULL,
        code text NOT NULL,
        city text NOT NULL,
        address text,
        latitude numeric(10, 7),
        longitude numeric(10, 7),
        capacity integer NOT NULL,
        status text NOT NULL DEFAULT 'active',
        max_drop_meters integer NOT NULL DEFAULT 200,
        safety_buffer integer NOT NULL DEFAULT 0,
        geom text,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_ports (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        odp_id uuid NOT NULL REFERENCES fibra_odps(id) ON DELETE RESTRICT,
        port_number integer NOT NULL,
        status text NOT NULL DEFAULT 'IDLE',
        reserved_by_isp_id uuid REFERENCES fibra_organizations(id) ON DELETE SET NULL,
        reservation_expires_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_subscriptions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        isp_organization_id uuid NOT NULL REFERENCES fibra_organizations(id) ON DELETE RESTRICT,
        provider_organization_id uuid NOT NULL REFERENCES fibra_organizations(id) ON DELETE RESTRICT,
        port_id uuid NOT NULL REFERENCES fibra_ports(id) ON DELETE RESTRICT,
        monthly_price numeric(12, 2) NOT NULL,
        currency text NOT NULL,
        status text NOT NULL DEFAULT 'active',
        start_date date NOT NULL,
        next_billing_date date NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_invoices (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        invoice_number text NOT NULL UNIQUE,
        subscription_id uuid NOT NULL REFERENCES fibra_subscriptions(id) ON DELETE RESTRICT,
        isp_organization_id uuid NOT NULL REFERENCES fibra_organizations(id) ON DELETE RESTRICT,
        provider_organization_id uuid NOT NULL REFERENCES fibra_organizations(id) ON DELETE RESTRICT,
        service_label text NOT NULL,
        amount numeric(12, 2) NOT NULL,
        currency text NOT NULL,
        billing_start date NOT NULL,
        billing_end date NOT NULL,
        due_date date NOT NULL,
        status text NOT NULL DEFAULT 'unpaid',
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_invoice_reminders (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        invoice_id uuid NOT NULL REFERENCES fibra_invoices(id) ON DELETE CASCADE,
        actor_user_id text NOT NULL,
        channel text NOT NULL DEFAULT 'manual',
        note text,
        sent_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_invoice_payment_claims (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        invoice_id uuid NOT NULL REFERENCES fibra_invoices(id) ON DELETE CASCADE,
        payer_organization_id uuid NOT NULL REFERENCES fibra_organizations(id) ON DELETE RESTRICT,
        payment_mode text NOT NULL,
        amount numeric(14, 2) NOT NULL,
        currency text NOT NULL,
        bank_reference text NOT NULL,
        status text NOT NULL DEFAULT 'pending',
        submitted_by_user_id text NOT NULL,
        reviewed_by_user_id text,
        review_note text,
        submitted_at timestamptz NOT NULL DEFAULT now(),
        reviewed_at timestamptz
      );
      CREATE UNIQUE INDEX IF NOT EXISTS fibra_invoice_payment_claim_pending_idx ON fibra_invoice_payment_claims (invoice_id) WHERE status = 'pending';
      CREATE TABLE IF NOT EXISTS fibra_wallet_topups (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL REFERENCES fibra_organizations(id) ON DELETE RESTRICT,
        amount numeric(14, 2) NOT NULL,
        currency text NOT NULL DEFAULT 'IDR',
        bank_reference text NOT NULL,
        status text NOT NULL DEFAULT 'pending',
        submitted_by_user_id text NOT NULL,
        reviewed_by_user_id text,
        review_note text,
        ledger_transaction_id uuid,
        submitted_at timestamptz NOT NULL DEFAULT now(),
        reviewed_at timestamptz
      );
      CREATE UNIQUE INDEX IF NOT EXISTS fibra_wallet_topup_org_reference_idx ON fibra_wallet_topups (organization_id, bank_reference);
      CREATE TABLE IF NOT EXISTS fibra_workspace_billing_contacts (
        organization_id uuid PRIMARY KEY REFERENCES fibra_organizations(id) ON DELETE CASCADE,
        verified_email text,
        pending_email text,
        verification_token_hash text UNIQUE,
        verification_expires_at timestamptz,
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_orders (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        circuit_id text NOT NULL,
        isp_organization_id uuid NOT NULL REFERENCES fibra_organizations(id) ON DELETE RESTRICT,
        provider_organization_id uuid NOT NULL REFERENCES fibra_organizations(id) ON DELETE RESTRICT,
        odp_id uuid NOT NULL,
        port_id uuid NOT NULL,
        status text NOT NULL DEFAULT 'PORT_RESERVED',
        customer_name text,
        customer_address text,
        monthly_price numeric(12, 2) NOT NULL,
        currency text NOT NULL,
        reservation_expires_at timestamptz,
        activated_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_order_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id uuid NOT NULL REFERENCES fibra_orders(id) ON DELETE CASCADE,
        actor_user_id text NOT NULL,
        action text NOT NULL,
        from_status text,
        to_status text,
        note text,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_wallet_transactions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL REFERENCES fibra_organizations(id) ON DELETE CASCADE,
        order_id uuid REFERENCES fibra_orders(id) ON DELETE SET NULL,
        type text NOT NULL,
        amount numeric(14, 2) NOT NULL,
        balance_after numeric(14, 2) NOT NULL,
        note text,
        actor_user_id text,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS fibra_notifications (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL REFERENCES fibra_organizations(id) ON DELETE CASCADE,
        type text NOT NULL,
        title text NOT NULL,
        message text NOT NULL,
        reference_type text,
        reference_id text,
        is_read boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now(),
        read_at timestamptz
      );
      CREATE INDEX IF NOT EXISTS fibra_notifications_org_idx ON fibra_notifications (organization_id, created_at);
      CREATE INDEX IF NOT EXISTS fibra_notifications_org_unread_idx ON fibra_notifications (organization_id, is_read);
    `);
  } finally {
    client.release();
  }
}

await createSchema();

export async function truncateAllTables() {
  const client = await pool.connect();
  try {
    await client.query("SET session_replication_role = 'replica';");
    const tables = [
      "fibra_platform_admin_audit",
      "fibra_platform_admins",
      "fibra_wallet_transactions",
      "fibra_wallet_topups",
      "fibra_workspace_billing_contacts",
      "fibra_order_events",
      "fibra_orders",
      "fibra_invoice_payment_claims",
      "fibra_invoice_reminders",
      "fibra_invoices",
      "fibra_subscriptions",
      "fibra_ports",
      "fibra_odps",
      "fibra_demarcations",
      "fibra_memberships",
      "fibra_organizations",
      "fibra_sessions",
      "fibra_users",
      "fibra_notifications",
    ];
    for (const table of tables) {
      try {
        await client.query(`TRUNCATE TABLE "${table}" CASCADE;`);
      } catch {
        // Table may not exist
      }
    }
    await client.query("SET session_replication_role = 'origin';");
  } finally {
    client.release();
  }
}
