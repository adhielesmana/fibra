---
name: Fibra pricing currency
description: Currency support and pricing comparisons in Fibra's FTTH marketplace.
---

Fibra provider price rules are IDR-only in the MVP. Do not add currencies to price entry until marketplace filters and group-price selection compare currencies explicitly.

**Why:** An ODP may belong to several priced groups, and raw amounts in different currencies cannot be safely ranked or compared by a max-price filter.

**How to apply:** When expanding currency support, make the selected currency part of marketplace price filtering and define how an ISP chooses between group prices in different currencies.
