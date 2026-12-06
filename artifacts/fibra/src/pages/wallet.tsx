import { useQuery } from "@tanstack/react-query";
import { Wallet, RefreshCw } from "lucide-react";
import { fetchWallet, type WalletTransaction } from "@/lib/orders";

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
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["wallet"],
    queryFn: fetchWallet,
    refetchInterval: 30_000,
  });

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
          <b>Manual top-up</b>
          <p>
            Platform administration records wallet top-ups. Ask the superadmin to add funds
            before reserving ports.
          </p>
        </article>
      </div>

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
