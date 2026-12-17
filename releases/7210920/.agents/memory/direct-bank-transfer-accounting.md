---
name: Direct bank-transfer accounting
description: How Fibra handles provider-direct invoice payments and platform fees.
---

Provider-direct invoice payments are verified by the provider and must not enter Fibra's provider payout totals. Once a provider confirms an ISP transfer, any configured commission is snapshotted as a separate receivable; the provider pays Fibra separately and a superadmin reconciles that fee transfer independently.

**Why:** the ISP transfers money straight to the provider, so Fibra cannot claim receipt or deduct a fee from the invoice payment. A receivable only becomes valid after the provider confirms the ISP transfer and the configured commission rate is recorded with it.

**How to apply:** keep provider-direct claims out of Fibra-managed settlements. Do not backdate receivables for older paid invoices without an explicitly approved commercial review; use the rate captured when a provider confirms an invoice for new receivables.
