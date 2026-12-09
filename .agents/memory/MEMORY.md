# Fibra agent memory

- Canonical product direction: `docs/PRD.md`. Architecture: `docs/architecture.md`.
  Delivery plan/status: `docs/roadmap.md`.
- Current milestone: Milestone 1 — reservations and orders. Deployed and verified
  end-to-end (reserve, dispatch, installation proof, accept, wallet escrow).
- Stack: React/Vite + Express + Drizzle + PostgreSQL, plus PostGIS and Redis.
  Do not rewrite to Next.js/NestJS/Go.
- Database is the source of truth. Redis is only a lock/TTL/rate-limit guard.
- Port lifecycle: `IDLE`, `RESERVED`, `ACTIVE`, `FAULTY`, `MAINTENANCE`.
  Reservations are atomic, carry a TTL, and expire back to `IDLE`.
- Every order/financial transition is transactional and append-only audited.
  Activation creates the billing circuit and first invoice.
- Schema changes use versioned Drizzle migrations only. Never `push` to
  production.
- Pricing starts in IDR; rate cards (MRC/OTC/min term) are planned.
- No demo data seeders or fake tenants. Production data is real.
- After every change: typecheck/build, commit, push `origin main`, redeploy, and
  verify `/api/healthz` and the public site.
- Never commit `.env`, credentials, passwords, or tokens.
