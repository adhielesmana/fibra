# Fibra — Canonical Product Direction

> This file is the canonical product and architecture direction for Fibra.
> It supersedes all earlier product framing in this repository. When code and
> this document disagree, treat this document as the target and record the gap
> in `docs/roadmap.md`.

---

# Product Requirements Document (PRD) & Technical Architecture Blueprint

## Project: B2B Open-Access FTTH Infrastructure Marketplace (ODP/FAT Exchange)

---

## 1. Executive Summary & Core Concept

A B2B multi-vendor Fiber-to-the-Home (FTTH) infrastructure marketplace connecting
wholesale **Infrastructure Providers (InfraCos / Suppliers)** with retail
**Internet Service Providers (ISPs / Buyers)** at the Optical Distribution Point
(ODP) / Fiber Access Terminal (FAT) level.

Multiple competing infrastructure providers can list their idle ODP/FAT ports on
a unified GIS map, allowing ISPs to check homepass feasibility, reserve ports in
real time, provision subscribers via standardized APIs or assisted workflows, and
receive consolidated wholesale billing.

---

## 2. Core System Pillars (Business & Technical Logic)

### 2.1 Spatial GIS & Coverage Matching Engine

- **Asset Ingestion:** Suppliers upload ODP/FAT locations via KMZ, KML, GeoJSON,
  CSV, or REST API with exact GPS coordinates (`lat`, `lng`), total port capacity
  (e.g., 8 or 16 ports), and live idle port counts.
- **Drop-Cable Feasibility Check:**
  - Supports single-coordinate lookup and **Bulk CSV Feasibility Checks**
    (up to 5,000+ sales leads per upload).
  - Calculates pole-route / walking distance (via routing engine like
    OSRM/Valhalla) as well as straight-line Haversine distance against the
    supplier's maximum drop-cable limit (e.g., `150m`–`250m`).
  - Returns all matching ODPs across all suppliers ranked by distance, price,
    and SLA rating.
- **Anti-Bypass Data Obfuscation:** Prior to a firm port reservation, the map
  reveals coverage availability, approximate distance, bandwidth tiers, pricing,
  and supplier SLA score—while masking exact pole numbers, ODP serial codes, and
  optical splicing details.

### 2.2 Real-Time Port Inventory & Concurrency Control

- **Atomic Port Locking & TTL (Time-To-Live):**
  - Because an ODP only has 8–16 ports, double-booking must be prevented using
    database row-level locking (`SELECT ... FOR UPDATE`) or distributed Redis
    locks (`SETNX`).
  - When an ISP reserves a port, it enters a `RESERVED` state with a configurable
    TTL countdown (e.g., `48` to `72` hours). If the ISP fails to submit
    installation details or dispatch within the TTL, the port automatically
    releases back to `IDLE`.
- **Order & Provisioning State Machine:**
  1. `INQUIRY` → Feasibility checked.
  2. `PORT_RESERVED` → Port locked; wallet hold placed for OTC + first month
     prorated MRC.
  3. `TECH_DISPATCHED` → Supplier assigns field technician; exact ODP pole
     coordinates unlocked.
  4. `INSTALLED_PENDING_QC` → Field technician uploads geo-tagged photos and
     Optical Power Meter (OPM) dBm readings.
  5. `PROVISIONING_VLAN` → OLT service-port created; ONT SN bound to ISP's
     S-VLAN/C-VLAN.
  6. `HANDOVER_ACCEPTED` → ISP NOC approves QC photos/dBm; billing clock
     officially starts (`ACTIVE`).
  7. `SUSPENDED` / `TERMINATED` → Port reclaimed and recycled back to `IDLE`
     after physical disconnect verification.

### 2.3 Technical Handover & Multi-Vendor OLT Abstraction

- **Network Handover Models:**
  - **Bit-Stream / Layer-2 Access (Primary):** Supplier owns the OLT and hands
    off subscriber traffic to the ISP at a regional Point of Presence (PoP) or
    Internet Exchange (IIX/OpenIXP) using QinQ (`S-VLAN` per ISP/PoP, `C-VLAN`
    per subscriber or OLT).
  - **Dark Fiber / Passive PON Split (Optional):** Dedicated splitter port
    handover for enterprise/backhaul circuits.
- **Multi-Vendor OLT Abstraction Layer:**
  - Suppliers operate heterogeneous OLT fleets (Huawei, ZTE, FiberHome, Nokia).
  - The platform exposes one standardized JSON REST API and webhook contract,
    translating payloads into vendor-specific TL1, SNMP, NETCONF, or EMS API
    commands on the supplier side.

### 2.4 Commercial, Wallet & Multi-Supplier Billing Engine

- **Flexible Rate Cards:** Suppliers configure pricing per region/cluster:
  - **MRC (Monthly Recurring Charge):** Tiered by bandwidth profile
    (e.g., 50 Mbps, 100 Mbps, 300 Mbps, 1 Gbps).
  - **OTC (One-Time Charge):** Installation/activation fee + optional excess
    drop-cable fee per meter beyond the free threshold (e.g., first `150m` free).
  - **Minimum Contract Term:** e.g., 6 or 12 months, with automated
    early-termination fee (ETF) calculation.
- **Prepaid Wallet & Escrow Hold:** ISPs top up a prepaid platform wallet (via
  Virtual Account / bank transfer). Reserving a port places an escrow hold,
  eliminating credit risk for infrastructure suppliers.
- **Automated Proration & Consolidated Invoicing:**
  - Billing starts on the exact timestamp of `HANDOVER_ACCEPTED`, prorated to
    the end of the calendar month.
  - ISPs receive **one consolidated monthly invoice** covering all leased ports
    across multiple suppliers.
  - The clearinghouse automatically splits payouts to each supplier after
    deducting platform commissions, SLA penalty rebates, and applicable taxes
    (VAT/PPN & WHT/PPh).

### 2.5 Federated SLA Tracking & Trouble Ticketing

- **Circuit-ID Ticketing:** ISPs open trouble tickets tied to a specific Circuit
  ID, routing directly to the owning supplier's NOC with a live MTTR
  (Mean Time To Repair) countdown clock (e.g., `4 hours` for P1 LOS/fiber cut).
- **Outage Blast-Radius Detection:** When a supplier's feeder cable or OLT PON
  port goes down, the system identifies all child ODPs and active ISP circuits
  downstream, automatically broadcasting a mass outage alert to affected ISPs.
- **Automated SLA Rebates:** If a supplier breaches their contracted uptime
  (e.g., `99.5%`) or MTTR window, the system calculates credit rebates and
  deducts them from the supplier's next payout while crediting the ISP's wallet.

### 2.6 Regulatory Compliance (KYB) & Anti-Poaching Safeguards

- **Know-Your-Business (KYB) Verification:** Mandatory verification of telecom
  operating licenses (e.g., *Izin Penyelenggaraan Jaringan Tetap Lokal* for
  Suppliers, *Izin Jasa Akses Internet / ISP* for Buyers), NIB, NPWP, and ASN
  before granting access to live infrastructure maps.
- **Anti-Poaching Audit & Legal Binding:**
  - Digital Master Service Agreement (MSA) with strict non-solicitation clauses.
  - **Anomaly Detection Engine:** Flags instances where a supplier rejects an
    ISP's port reservation citing "ODP full/no coverage" and subsequently
    activates their own retail subscriber at the same GPS coordinate within
    30–60 days.

---

## 3. Complete User Interface (UI) Specifications

The platform consists of **four distinct user interfaces** plus cross-cutting
system modules.

### 3.1 ISP Portal (Buyer Web App)

- **Interactive GIS Coverage & Feasibility Map:**
  - Single-pin search (address/GPS) + **Bulk CSV Lead Checker** (upload CSV of
    leads → download enriched CSV with nearest ODP, supplier, distance, and
    pricing).
  - Layer filters: Supplier, Available Ports (`>0`), Bandwidth Tiers, SLA Rating,
    and Price Range.
  - ODP Side-Drawer: Color-coded capacity status (`Green` = >3 ports free,
    `Yellow` = 1–3 ports free, `Red` = Full), drop distance, SLA score, pricing
    breakdown, and **"Reserve Port"** button.
- **Order & Provisioning Pipeline (Kanban & Table):**
  - Live status tracker with TTL reservation countdown timers.
  - **Technical Provisioning Form:** Input customer ONT Serial Number (SN), MAC
    address, PPPoE/IPoE mode, and select handover PoP + S-VLAN/C-VLAN.
  - **Proof-of-Installation (PoI) Review Modal:** Displays watermarked field
    photos (ODP patch, OPM dBm reading, ONT SN) with **"Accept Handover"** or
    **"Reject / Request Rework"** buttons.
- **Active Circuits & Telemetry Inventory:**
  - Master table of all active circuits with live ONT status
    (`Online`/`LOS`/`DyingGasp`), RX/TX optical power (`dBm`), and bandwidth
    utilization graphs.
  - Self-service actions: Bandwidth upgrade/downgrade, ONT remote reboot, port
    relocation, and termination request.
- **NOC & Incident Center:**
  - Live Outage Blast-Radius banner listing impacted subscribers during upstream
    supplier outages.
  - Trouble ticket desk with SLA countdown timers, technician ETA, and real-time
    NOC chat log.
- **Billing & Wallet Hub:**
  - Prepaid wallet balance, auto-top-up threshold rules, consolidated monthly
    statements, per-supplier breakdown, SLA rebate ledger, and tax invoice
    downloads.

### 3.2 Infrastructure Provider Portal (Supplier Web App)

- **Asset & GIS Inventory Manager:**
  - **Bulk Geo-Importer:** Drag-and-drop KMZ/KML/GeoJSON/CSV parser with map
    preview and validation rules (flags duplicate ODP codes, out-of-bounds
    coordinates, or invalid port counts).
  - **Visual Splitter Hierarchy Tree:** Interactive tree
    (`OLT` → `PON Port` → `ODC` → `ODP/FAT` → `Port 1–16`) showing color-coded
    port states (`Idle`, `Reserved`, `Active [ISP]`, `Damaged`, `Internal`).
  - **Port Lock / Maintenance Toggle:** Mark specific ports or ODPs as
    "Maintenance" or "Internal Use" to hide them from the marketplace.
- **Commercial Catalog & NNI Manager:**
  - Rate-card builder by city/polygon (MRC tiers, OTC fees, free drop-cable
    meter limits, minimum contract terms).
  - **Handover PoP / NNI Manager:** Manage physical interconnect ports at Data
    Centers/IXPs, port capacity utilization, and S-VLAN pool allocations per ISP.
- **Order Fulfillment & Dispatch Queue:**
  - Incoming reservation queue with audible alerts and SLA acceptance timers.
  - **Technician Dispatch Assigner:** Assign work orders to internal field teams
    or third-party contractors.
  - **Zero-Touch OLT Provisioning Console:** Live log viewer showing automated
    commands pushed to Huawei/ZTE/FiberHome OLTs, with a manual override button
    if an OLT API times out.
- **Revenue, Utilization & SLA Scorecard:**
  - Port utilization heatmap (identifies low-occupancy ODPs for promotional
    discounting).
  - Financial payout ledger showing gross MRC/OTC earned, platform commission
    fees, SLA penalty deductions, and bank settlement status.

### 3.3 Field Technician Mobile App (PWA / Native iOS & Android)

- **Turn-by-Turn GIS Routing:** Deep-links to Google Maps / Waze with exact ODP
  pole coordinates and customer house pin (unlocked only upon work-order
  assignment).
- **Mandatory Guided Installation Checklist:**
  - **QR / Barcode Scanner:** Scan ODP QR sticker, splitter port tag, and ONT
    serial barcode to eliminate manual entry errors.
  - **Anti-Fraud Camera Module:** Forces live camera capture (gallery upload
    disabled) with embedded GPS coordinates, compass bearing, and server-synced
    timestamp watermarks for:
    1. Open ODP showing clean patch cord routing and labeled port number.
    2. Optical Power Meter (OPM) screen clearly showing valid signal
       (`-18 dBm` to `-24 dBm`).
    3. Drop cable tension clamps and slack loop at pole and customer wall entry.
    4. Installed ONT at customer premise showing `PON` solid green LED.
- **Offline-First Sync Engine:** Caches work orders, photos, and dBm readings in
  local SQLite/IndexedDB when working in zero-signal areas, auto-syncing once
  connectivity returns.
- **Field Exception Reporting:** One-tap incident codes
  (`Pole Blocked / Permit Denied`, `ODP Physically Damaged`,
  `No Fiber Core Continuity`, `Customer Premise Unreachable`) that pause the SLA
  clock and alert both NOCs.

### 3.4 Marketplace Super-Admin Console (Platform Governance)

- **KYB & Onboarding Desk:** Review and approve telecom licenses, NIB, tax IDs,
  and ASN records; manage account suspension/tier limits.
- **GIS Coverage Overlap & Anti-Poaching Monitor:**
  - Multi-provider density heatmap (identifies competitive zones vs.
    single-supplier zones).
  - Anomaly audit logs comparing rejected ISP reservations against supplier
    retail activations.
- **SLA & Dispute Arbitration Center:** Side-by-side audit timeline (ISP
  telemetry logs vs. Supplier OLT logs vs. timestamped field photos) to
  adjudicate contested SLA breaches or installation rejections.
- **Financial Clearinghouse & Tax Ledger:** Configure platform take-rates /
  commissions, monitor escrow wallet liabilities, release supplier payouts, and
  generate tax withholding reports.

### 3.5 Cross-Cutting UX Essentials

- **Role-Based Access Control (RBAC):** Granular permissions per organization
  (`Org Admin`, `Sales / Pre-Sales`, `NOC / Network Engineer`,
  `Field Technician`, `Finance / Billing`).
- **Multi-Channel Notification Engine:** Event-driven alerts via In-App
  Notifications, WhatsApp Business API, Telegram Bot, Email, and Outbound
  Webhooks.
- **Developer Portal & Sandbox:** Self-service API key generation, interactive
  OpenAPI/Swagger documentation, webhook signature verification
  (`HMAC-SHA256`), and sandbox OLT/GIS simulator.

---

## 4. Technical Architecture & Database Blueprint (For Engineering Team)

### 4.1 Recommended Tech Stack

- **Frontend (Web Portals):** React / Next.js (TypeScript), Tailwind CSS,
  Mapbox GL JS or MapLibre GL + Deck.gl (for rendering 100,000+ ODP markers
  smoothly).
- **Mobile App (Field Tech):** React Native / Expo or Flutter with offline SQLite
  storage (`WatermelonDB` / `Drift`).
- **Backend Core:** Go (Golang) or Node.js (NestJS/TypeScript) for
  high-concurrency order/port locking; Python (FastAPI) for GIS spatial batch
  processing and OLT telemetry workers.
- **Database & Spatial Engine:** PostgreSQL 16 + **PostGIS** (essential for
  `ST_DWithin`, `ST_Distance`, polygon containment, and spatial indexing) +
  **Redis** (port reservation TTL keys, distributed locks, rate limiting).
- **Message Broker & Workers:** RabbitMQ or Kafka / BullMQ for async OLT
  provisioning jobs, webhook retries, and billing cron jobs.
- **Object Storage:** AWS S3 / MinIO for KMZ/GeoJSON files and watermarked
  installation photos.

### 4.2 Core Database Entities (Simplified Schema)

- `organizations`: `id`, `name`, `type` (`SUPPLIER` | `ISP` | `HYBRID`),
  `kyb_status`, `asn`, `license_number`, `wallet_balance`
- `users`: `id`, `org_id`, `role`, `email`, `phone`, `mfa_enabled`
- `network_pops`: `id`, `supplier_id`, `name`, `location_geom` (PostGIS Point),
  `datacenter_code`
- `nni_interconnects`: `id`, `pop_id`, `supplier_id`, `isp_id`,
  `port_capacity_gbps`, `svlan_range_start`, `svlan_range_end`
- `olts`: `id`, `supplier_id`, `pop_id`, `vendor`
  (`HUAWEI` | `ZTE` | `FIBERHOME` | `NOKIA`), `mgmt_ip`, `api_driver`
- `odps`: `id`, `supplier_id`, `olt_id`, `pon_port`, `odp_code`,
  `geom` (PostGIS Point, SRID 4326), `total_ports`, `available_ports`,
  `max_drop_meters`, `status`
- `odp_ports`: `id`, `odp_id`, `port_number`, `status`
  (`IDLE` | `RESERVED` | `ACTIVE` | `FAULTY` | `MAINTENANCE`),
  `reserved_by_isp_id`, `reservation_expires_at`
- `rate_cards`: `id`, `supplier_id`, `region_polygon` (PostGIS Polygon),
  `bandwidth_mbps`, `mrc_amount`, `otc_amount`, `free_drop_meters`,
  `extra_meter_rate`, `min_term_months`
- `orders`: `id`, `circuit_id`, `isp_id`, `supplier_id`, `odp_id`,
  `odp_port_id`, `rate_card_id`, `customer_geom` (PostGIS Point),
  `drop_distance_meters`, `ont_sn`, `svlan`, `cvlan`, `status`, `activated_at`
- `installation_proofs`: `id`, `order_id`, `tech_user_id`, `photo_type`,
  `s3_url`, `captured_geom`, `opm_dbm_value`, `captured_at`
- `tickets`: `id`, `order_id`, `opened_by_org_id`,
  `severity` (`P1` | `P2` | `P3`), `status`, `sla_deadline_at`, `resolved_at`
- `ledger_transactions`: `id`, `org_id`, `order_id`,
  `type` (`TOPUP` | `ESCROW_HOLD` | `MRC_CHARGE` | `SLA_REBATE` | `PAYOUT`),
  `amount`, `balance_after`, `created_at`

---

## 5. Additional Critical Edge Cases & Engineering Guardrails

To ensure production readiness, engineering teams must also implement the
following:

1. **Dual-Role Organizations (`HYBRID` Type):** Many regional telecom companies
   operate both as an Infrastructure Provider in District A and a retail ISP in
   District B. Allow a single company account to toggle between Supplier and ISP
   workspaces without creating separate corporate entities.
2. **Capacity Buffer / Overbooking Protection:** Allow suppliers to set a
   "safety buffer" (e.g., always keep 1 port unbookable on an 8-port ODP for
   emergency replacement) so a single damaged splitter port does not force an
   order cancellation.
3. **Graceful OLT API Fallback Mode:** Smaller infrastructure suppliers may not
   have automated OLT APIs ready on Day 1. Every provisioning step must support
   **two modes per supplier**: `AUTO_API` (pushes directly to OLT) and
   `MANUAL_NOC` (sends structured task to Supplier NOC portal/Telegram to
   execute manually and paste confirmation).
4. **Drop-Cable Obstruction & Re-Routing Workflow:** If a technician arrives
   on-site and discovers a river, toll road, or private property blocks the
   straight-line path—increasing actual cable length from `120m` to `230m`—the
   app must allow submitting a **Change Order (Excess Drop Distance)** for
   instant ISP approval before pulling cable.
5. **Audit Logging & Immutability:** All port status transitions, wallet ledger
   entries, KYB approvals, and installation photo uploads must write to an
   append-only audit log for financial reconciliation and dispute arbitration.

---

## 6. Recommended Phased Delivery Roadmap

- **Phase 1: Core Marketplace MVP (Weeks 1–8)**
  - KYB onboarding, PostGIS ODP map + CSV/KMZ bulk uploader, single & bulk
    feasibility lookup, Redis atomic port locking, manual-assisted order
    workflow, Field Tech PWA (camera + OPM dBm upload), prepaid wallet, and
    basic Circuit-ID ticketing.
- **Phase 2: Financial Automation & Scale (Weeks 9–14)**
  - Automated monthly prorated billing engine, consolidated ISP invoicing,
    supplier split payouts, SLA countdown & automated rebate engine, and OSRM
    pole/road routing distance calculation.
- **Phase 3: Zero-Touch Network Automation (Weeks 15–20)**
  - Multi-vendor OLT provisioning drivers (Huawei/ZTE/FiberHome), live ONT
    optical telemetry polling (`dBm` / `LOS` alerts), outage blast-radius
    detection, and public OpenAPI + Webhook developer portal.
