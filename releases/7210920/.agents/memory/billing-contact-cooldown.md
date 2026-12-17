---
name: Billing contact cooldown
description: Rate-limit billing verification email requests per workspace without letting contact removal clear the limit.
---

Keep the billing verification cooldown timestamp even when a workspace removes its active or pending billing contact.

**Why:** Removing the contact should not provide a way to immediately bypass email throttling.

**How to apply:** Preserve the cooldown state separately from verified/pending email fields when changing billing-contact removal or retry behavior.
