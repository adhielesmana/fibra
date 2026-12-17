import { serializeCsv } from "./provider-fee-export-csv.mjs";

export const providerSettlementCsvHeaders = Object.freeze([
  "settlement_period_start",
  "settlement_period_end",
  "release_reference",
  "invoice_number",
  "isp",
  "service",
  "invoice_amount",
  "currency",
  "settlement_gross_amount",
  "platform_fee",
  "sla_penalty",
  "provider_net",
]);

function cents(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : null;
}

export function providerSettlementReconciles(settlement) {
  const invoices = Array.isArray(settlement?.invoices) ? settlement.invoices : [];
  const gross = cents(settlement?.grossAmount);
  if (gross === null) return false;
  let invoiceTotal = 0;
  for (const invoice of invoices) {
    const amount = cents(invoice?.amount);
    if (amount === null) return false;
    if (invoice?.currency && settlement?.currency && invoice.currency !== settlement.currency) return false;
    invoiceTotal += amount;
  }
  return invoiceTotal === gross;
}

export function mapProviderSettlementCsvRows(settlement) {
  if (!providerSettlementReconciles(settlement)) {
    throw new Error("This settlement’s paid invoice total does not match its gross amount.");
  }

  const invoices = Array.isArray(settlement.invoices) ? settlement.invoices : [];
  if (!invoices.length) return [[
    settlement.periodStart,
    settlement.periodEnd,
    settlement.bankReference,
    "No paid invoices",
    "",
    "",
    0,
    settlement.currency,
    settlement.grossAmount,
    settlement.platformFee,
    settlement.slaPenalty,
    settlement.netAmount,
  ]];

  return invoices.map((invoice) => [
    settlement.periodStart,
    settlement.periodEnd,
    settlement.bankReference,
    invoice.invoiceNumber,
    invoice.ispName,
    invoice.serviceLabel,
    invoice.amount,
    invoice.currency || settlement.currency,
    settlement.grossAmount,
    settlement.platformFee,
    settlement.slaPenalty,
    settlement.netAmount,
  ]);
}

export function providerSettlementCsv(settlement) {
  return serializeCsv(providerSettlementCsvHeaders, mapProviderSettlementCsvRows(settlement));
}

function html(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function money(value, currency) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency: currency || "IDR",
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount} ${currency || ""}`.trim();
  }
}

export function buildProviderSettlementPrintHtml(settlement) {
  if (!providerSettlementReconciles(settlement)) {
    throw new Error("This settlement’s paid invoice total does not match its gross amount.");
  }

  const currency = settlement.currency || "IDR";
  const invoices = Array.isArray(settlement.invoices) ? settlement.invoices : [];
  const rows = invoices.length
    ? invoices.map((invoice) => `<tr>
        <td>${html(invoice.invoiceNumber)}</td>
        <td>${html(invoice.ispName)}</td>
        <td>${html(invoice.serviceLabel)}</td>
        <td>${html(invoice.billingStart)} – ${html(invoice.billingEnd)}</td>
        <td class="amount">${html(money(invoice.amount, invoice.currency || currency))}</td>
      </tr>`).join("")
    : `<tr><td colspan="5">No paid invoices were included in this settlement.</td></tr>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Provider settlement ${html(settlement.periodStart)} – ${html(settlement.periodEnd)}</title>
  <style>
    *{box-sizing:border-box}body{margin:0;padding:40px;color:#243b3a;font:14px/1.5 Arial,sans-serif}
    main{max-width:900px;margin:auto}h1{margin:0;font-size:26px}header p{margin:5px 0 26px;color:#60726d}
    .meta,.totals{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:18px 0}
    .meta div,.totals div{padding:12px;border:1px solid #dce3dc;border-radius:5px}
    small{display:block;margin-bottom:5px;color:#73847d;font-size:11px;text-transform:uppercase;letter-spacing:.04em}
    strong{font-size:14px}table{width:100%;border-collapse:collapse;margin-top:22px}
    th,td{padding:10px;border-bottom:1px solid #dce3dc;text-align:left;vertical-align:top}
    th{background:#f3f6f1;color:#526761;font-size:11px;text-transform:uppercase}
    .amount{text-align:right;white-space:nowrap}.totals{grid-template-columns:repeat(4,1fr)}
    .totals strong{display:block}.note{margin-top:20px;color:#60726d;font-size:11px}
    @media print{body{padding:0}main{max-width:none}.meta div,.totals div{break-inside:avoid}}
  </style>
</head>
<body>
  <main>
    <header>
      <h1>Provider settlement report</h1>
      <p>Paid Fibra-managed invoices and settlement reconciliation</p>
    </header>
    <section class="meta">
      <div><small>Settlement period</small><strong>${html(settlement.periodStart)} – ${html(settlement.periodEnd)}</strong></div>
      <div><small>Release reference</small><strong>${html(settlement.bankReference || "Not released")}</strong></div>
      <div><small>Currency</small><strong>${html(currency)}</strong></div>
    </section>
    <table>
      <thead><tr><th>Invoice number</th><th>ISP</th><th>Service</th><th>Billing period</th><th class="amount">Amount</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <section class="totals">
      <div><small>Invoice total / gross</small><strong>${html(money(settlement.grossAmount, currency))}</strong></div>
      <div><small>Platform fee</small><strong>${html(money(settlement.platformFee, currency))}</strong></div>
      <div><small>SLA penalty</small><strong>${html(money(settlement.slaPenalty, currency))}</strong></div>
      <div><small>Provider net</small><strong>${html(money(settlement.netAmount, currency))}</strong></div>
    </section>
    <p class="note">The invoice total reconciles with the settlement gross amount.</p>
  </main>
</body>
</html>`;
}
