---
name: Route test auth boundary
description: How to test authenticated Express routes while preserving real authorization and database behavior.
---

For route tests that need real database and authorization behavior, replace the Clerk identity lookup at the bundling boundary and provide a test user ID through the request. Keep workspace-role and platform-admin checks connected to the real database.

**Why:** Clerk's `getAuth` verifies that Clerk middleware ran; setting `req.auth` directly does not satisfy that middleware check.

**How to apply:** When bundling an API route for HTTP tests, alias only the `@clerk/express` auth helper to a small test stub, then seed the reviewer memberships or platform-admin row in PostgreSQL.
