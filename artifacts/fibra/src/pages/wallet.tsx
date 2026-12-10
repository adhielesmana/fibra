import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Plus, RefreshCw, Wallet } from "lucide-react";
import { fetchWallet, submitWalletTopup, type WalletTransaction } from "@/lib/orders";

function money(amount: number, currency = "IDR") {
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}

function dateTime(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function typeLabel(type: string) {
  return type
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function amountClass(transaction: WalletTransaction) {
  if (transaction.amount > 0) return "wallet-amount wallet-amount-in";
  if (transaction.amount < 0) return "wallet-amount wallet-amount-out";
  return "wallet-amount";
}

export default function WalletPage() {
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["wallet"],
    queryFn: fetchWallet,
    refetchInterval: 30_000,
  });

  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [notice, setNotice] = useState("");
  const [formError, setFormError] = useState("");

  const topup = useMutation({
    mutationFn: () => submitWalletTopup({ amount: Number(amount), bankReference: reference.trim() }),
    onSuccess: () => {
      setNotice("Top-up submitted. It will be credited after review.");
      setAmount("");
      setReference("");
      void qc.invalidateQueries({ queryKey: ["wallet"] });
    },
    onError: (error) => setFormError(error instanceof Error ? error.message : "Could not submit the top-up."),
  });

  const instructions = data?.paymentInstructions ?? null;

  return (
    <div className="wallet-page">
      <div className="section-title">
        <div>
          <div className="eyebrow">WALLET & LEDGER</div>
          <h1>Prepaid wallet.</h1>
          <p>Reservations place an escrow hold; cancellation or TTL expiry releases it.</p>
        </div>
        <div className="section-actions">
          <button className="icon-button" onClick={() => void refetch()} aria-label="Refresh wallet">
            <RefreshCw size={16} className={isFetching ? "admin-spinning" : ""} />
          </button>
        </div>
      </div>

      <div className="wallet-grid">
        <article className="wallet-balance">
          <span><Wallet size={18} /> Available balance</span>
          <strong>{isLoading ? "…" : money(data?.balance ?? 0, data?.currency ?? "IDR")}</strong>
          <small>Escrow holds are deducted immediately and released on cancel/expiry.</small>
        </article>
        <article className="wallet-note">
          <b><Building2 size={15} /> Top up by bank transfer</b>
          {instructions ? (
            <p>Transfer to <strong>{instructions.bankName}</strong> · {instructions.accountName} · <span className="font-mono">{instructions.accountNumber}</span>, then record it below with the bank reference.</p>
          ) : (
            <p>Bank transfer details are not configured yet. Contact the platform superadmin.</p>
          )}
          <form
            className="wallet-topup-form"
            onSubmit={(event) => {
              event.preventDefault();
              setNotice("");
              setFormError("");
              topup.mutate();
            }}
          >
            <label className="field"><span>Amount (IDR)</span>
              <input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="1000000" required />
            </label>
            <label className="field"><span>Bank reference</span>
              <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="TRX-123456" required />
            </label>
            <button className="btn btn-primary" type="submit" disabled={topup.isPending || !amount || reference.trim().length < 3}>
              {topup.isPending ? "Submitting…" : "Submit top-up"} <Plus size={15} />
            </button>
          </form>
          {notice && <p className="wallet-ok">{notice}</p>}
          {formError && <p className="form-error">{formError}</p>}
        </article>
      </div>

      {data?.topUps && data.topUps.length > 0 && (
        <div className="panel table-panel">
          <div className="table-wrap">
            <table>
              <thead><tr><th>TOP-UP</th><th>AMOUNT</th><th>REFERENCE</th><th>STATUS</th><th>DATE</th></tr></thead>
              <tbody>
                {data.topUps.map((t) => (
                  <tr key={t.id}>
                    <td><b>{typeLabel(t.status)}</b></td>
                    <td>{money(t.amount, t.currency)}</td>
                    <td className="font-mono">{t.bankReference}</td>
                    <td><span className={`status status-${t.status}`}>{t.status}</span></td>
                    <td>{dateTime(t.submittedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isError ? (
        <div className="admin-empty admin-error">
          Could not load the wallet. <button className="table-link" onClick={() => void refetch()}>Retry</button>
        </div>
      ) : isLoading ? (
        <div className="admin-empty">Loading wallet ledger…</div>
      ) : !data?.transactions.length ? (
        <div className="admin-empty">No wallet transactions yet.</div>
      ) : (
        <div className="panel table-panel">
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>TYPE</th><th>AMOUNT</th><th>BALANCE AFTER</th><th>NOTE</th><th>DATE</th></tr>
              </thead>
              <tbody>
                {data.transactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td><b>{typeLabel(transaction.type)}</b></td>
                    <td><span className={amountClass(transaction)}>{money(transaction.amount, data.currency)}</span></td>
                    <td>{money(transaction.balanceAfter, data.currency)}</td>
                    <td>{transaction.note ?? "—"}</td>
                    <td>{dateTime(transaction.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
