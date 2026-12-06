import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useGetWorkspaceContext } from "@workspace/api-client-react";
import { Check, Clock3, MapPin, RefreshCw, Truck, Upload, X } from "lucide-react";
import {
  acceptOrder,
  cancelOrder,
  dispatchOrder,
  fetchOrders,
  rejectOrder,
  submitInstallation,
  terminateOrder,
  updateOrderDetails,
  type OrderRecord,
  type OrderStatus,
} from "@/lib/orders";

const openStatuses: OrderStatus[] = [
  "PORT_RESERVED",
  "TECH_DISPATCHED",
  "INSTALLED_PENDING_QC",
];

const statusLabels: Record<string, string> = {
  INQUIRY: "Inquiry",
  PORT_RESERVED: "Port reserved",
  TECH_DISPATCHED: "Technician dispatched",
  INSTALLED_PENDING_QC: "Awaiting ISP QC",
  PROVISIONING_VLAN: "Provisioning VLAN",
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
  TERMINATED: "Terminated",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
};

function money(amount: number | null | undefined, currency = "IDR") {
  if (amount == null) return "—";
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

function dateTime(value: string | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function Countdown({ expiresAt }: { expiresAt: string | null }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!expiresAt) return null;
  const remaining = new Date(expiresAt).getTime() - now;
  if (remaining <= 0) return <span className="order-ttl order-ttl-expired">Expired</span>;

  const hours = Math.floor(remaining / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  const seconds = Math.floor((remaining % 60_000) / 1000);
  return (
    <span className="order-ttl">
      {hours}h {String(minutes).padStart(2, "0")}m {String(seconds).padStart(2, "0")}s
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`order-status order-status-${status.toLowerCase()}`}>
      {statusLabels[status] ?? status}
    </span>
  );
}

export default function OrdersPage() {
  const workspace = useGetWorkspaceContext();
  const isProvider = workspace.data?.workspace?.kind === "provider";
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [detailsOrder, setDetailsOrder] = useState<OrderRecord | null>(null);
  const [installOrder, setInstallOrder] = useState<OrderRecord | null>(null);
  const [draft, setDraft] = useState({
    customerName: "",
    customerAddress: "",
    ontSn: "",
    ontMac: "",
    wanMode: "",
    svlan: "",
    cvlan: "",
  });
  const [installDraft, setInstallDraft] = useState({ opmDbm: "", photoUrl: "", note: "" });

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["orders"],
    queryFn: fetchOrders,
    refetchInterval: 15_000,
  });

  const orders = data ?? [];
  const openCount = useMemo(
    () => orders.filter((order) => openStatuses.includes(order.status)).length,
    [orders],
  );
  const activeCount = useMemo(
    () => orders.filter((order) => order.status === "ACTIVE").length,
    [orders],
  );

  const run = async (id: string, action: () => Promise<unknown>): Promise<boolean> => {
    setBusy(id);
    setNotice("");
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      await queryClient.invalidateQueries({ queryKey: ["wallet"] });
      setNotice("Order updated.");
      return true;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not update this order.");
      return false;
    } finally {
      setBusy("");
    }
  };

  const openDetails = (order: OrderRecord) => {
    setDetailsOrder(order);
    setDraft({
      customerName: order.customerName ?? "",
      customerAddress: order.customerAddress ?? "",
      ontSn: order.ontSn ?? "",
      ontMac: order.ontMac ?? "",
      wanMode: order.wanMode ?? "",
      svlan: order.svlan == null ? "" : String(order.svlan),
      cvlan: order.cvlan == null ? "" : String(order.cvlan),
    });
  };

  const submitDetails = async (event: FormEvent) => {
    event.preventDefault();
    if (!detailsOrder) return;
    const ok = await run(detailsOrder.id, () =>
      updateOrderDetails(detailsOrder.id, {
        customerName: draft.customerName || undefined,
        customerAddress: draft.customerAddress || undefined,
        ontSn: draft.ontSn || undefined,
        ontMac: draft.ontMac || undefined,
        wanMode: draft.wanMode || undefined,
        svlan: draft.svlan ? Number(draft.svlan) : undefined,
        cvlan: draft.cvlan ? Number(draft.cvlan) : undefined,
      }),
    );
    if (ok) setDetailsOrder(null);
  };

  const submitInstall = async (event: FormEvent) => {
    event.preventDefault();
    if (!installOrder) return;
    const ok = await run(installOrder.id, () =>
      submitInstallation(installOrder.id, {
        opmDbm: installDraft.opmDbm ? Number(installDraft.opmDbm) : undefined,
        photoUrl: installDraft.photoUrl || undefined,
        note: installDraft.note || undefined,
      }),
    );
    if (ok) setInstallOrder(null);
  };

  return (
    <div className="orders-page">
      <div className="section-title">
        <div>
          <div className="eyebrow">{isProvider ? "PROVIDER FULFILLMENT" : "ORDER PIPELINE"}</div>
          <h1>{isProvider ? "Fulfill port orders." : "Reservations & orders."}</h1>
          <p>
            {isProvider
              ? "Dispatch technicians, submit installation proof, and hand over service."
              : "Track reservations, submit technical details, and accept handover."}
          </p>
        </div>
        <div className="section-actions">
          <span className="count-chip">{openCount} open</span>
          <button className="icon-button" onClick={() => void refetch()} aria-label="Refresh orders">
            <RefreshCw size={16} className={isFetching ? "admin-spinning" : ""} />
          </button>
        </div>
      </div>

      <div className="order-summary">
        <div><small>Total orders</small><b>{orders.length}</b></div>
        <div><small>Open</small><b>{openCount}</b></div>
        <div><small>Active circuits</small><b>{activeCount}</b></div>
        <div><small>Reservation TTL</small><b>72h</b></div>
      </div>

      {notice && <div className="toast-inline">{notice}</div>}

      {isLoading ? (
        <div className="admin-empty">Loading orders…</div>
      ) : isError ? (
        <div className="admin-empty admin-error">
          Could not load orders. <button className="table-link" onClick={() => void refetch()}>Retry</button>
        </div>
      ) : !orders.length ? (
        <div className="admin-empty">
          {isProvider
            ? "No orders yet. ISP reservations will appear here."
            : "No reservations yet. Reserve a port from the marketplace map."}
        </div>
      ) : (
        <div className="order-grid">
          {orders.map((order) => {
            const counterparty = isProvider ? order.ispName : order.providerName;
            const canEditDetails =
              !isProvider &&
              (order.status === "PORT_RESERVED" || order.status === "TECH_DISPATCHED");
            const canCancel =
              !isProvider &&
              (order.status === "PORT_RESERVED" || order.status === "TECH_DISPATCHED");
            const canDispatch = isProvider && order.status === "PORT_RESERVED";
            const canInstall = isProvider && order.status === "TECH_DISPATCHED";
            const canAccept = !isProvider && order.status === "INSTALLED_PENDING_QC";
            const canTerminate = order.status === "ACTIVE";

            return (
              <article className="order-card" key={order.id}>
                <div className="order-card-head">
                  <div>
                    <span className="font-mono order-circuit">{order.circuitId}</span>
                    <h3>{order.odpName}</h3>
                    <small>{order.odpCode} · Port {String(order.portNumber).padStart(2, "0")}</small>
                  </div>
                  <StatusBadge status={order.status} />
                </div>

                <div className="order-meta">
                  <div><small>{isProvider ? "Customer (ISP)" : "Provider"}</small><b>{counterparty}</b></div>
                  <div><small>Monthly</small><b>{money(order.monthlyPrice, order.currency)}</b></div>
                  <div><small>Created</small><b>{dateTime(order.createdAt)}</b></div>
                  {order.status === "PORT_RESERVED" && (
                    <div><small>Reservation expires</small><Countdown expiresAt={order.reservationExpiresAt} /></div>
                  )}
                </div>

                {(order.customerName || order.customerAddress) && (
                  <div className="order-customer">
                    <MapPin size={14} />
                    <span>
                      {order.customerName || "Customer"}
                      {order.customerAddress ? ` · ${order.customerAddress}` : ""}
                    </span>
                  </div>
                )}

                {(order.ontSn || order.ontMac || order.svlan || order.cvlan) && (
                  <div className="order-tech">
                    {order.ontSn && <span>ONT SN: <b>{order.ontSn}</b></span>}
                    {order.ontMac && <span>MAC: <b>{order.ontMac}</b></span>}
                    {order.wanMode && <span>WAN: <b>{order.wanMode}</b></span>}
                    {order.svlan && <span>S-VLAN: <b>{order.svlan}</b></span>}
                    {order.cvlan && <span>C-VLAN: <b>{order.cvlan}</b></span>}
                  </div>
                )}

                <div className="order-actions">
                  {canEditDetails && (
                    <button className="btn btn-outline" onClick={() => openDetails(order)}>Customer & technical details</button>
                  )}
                  {canDispatch && (
                    <button
                      className="btn btn-primary"
                      disabled={busy === order.id}
                      onClick={() => void run(order.id, () => dispatchOrder(order.id))}
                    >
                      <Truck size={15} /> Dispatch technician
                    </button>
                  )}
                  {canInstall && (
                    <button className="btn btn-primary" onClick={() => {
                      setInstallOrder(order);
                      setInstallDraft({ opmDbm: "", photoUrl: "", note: "" });
                    }}>
                      <Upload size={15} /> Submit installation proof
                    </button>
                  )}
                  {canAccept && (
                    <>
                      <button
                        className="btn btn-primary"
                        disabled={busy === order.id}
                        onClick={() => void run(order.id, () => acceptOrder(order.id))}
                      >
                        <Check size={15} /> Accept handover
                      </button>
                      <button
                        className="btn btn-outline"
                        disabled={busy === order.id}
                        onClick={() => {
                          const note = window.prompt("What should be reworked?") ?? "";
                          if (note) void run(order.id, () => rejectOrder(order.id, note));
                        }}
                      >
                        Request rework
                      </button>
                    </>
                  )}
                  {canCancel && (
                    <button
                      className="btn btn-outline"
                      disabled={busy === order.id}
                      onClick={() => {
                        if (window.confirm(`Cancel reservation ${order.circuitId}?`)) {
                          void run(order.id, () => cancelOrder(order.id));
                        }
                      }}
                    >
                      Cancel reservation
                    </button>
                  )}
                  {canTerminate && (
                    <button
                      className="btn btn-outline"
                      disabled={busy === order.id}
                      onClick={() => {
                        if (window.confirm(`Terminate circuit ${order.circuitId}?`)) {
                          void run(order.id, () => terminateOrder(order.id));
                        }
                      }}
                    >
                      Terminate circuit
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {detailsOrder && (
        <div className="modal-backdrop" onClick={() => setDetailsOrder(null)}>
          <div className="form-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="eyebrow">ORDER {detailsOrder.circuitId}</div>
                <h2>Customer & technical details</h2>
              </div>
              <button className="icon-button" aria-label="Close" onClick={() => setDetailsOrder(null)}>
                <X size={17} />
              </button>
            </div>
            <form onSubmit={submitDetails} className="modal-form">
              <label className="field"><span>Customer name</span><input value={draft.customerName} onChange={(event) => setDraft({ ...draft, customerName: event.target.value })} /></label>
              <label className="field"><span>Customer address</span><input value={draft.customerAddress} onChange={(event) => setDraft({ ...draft, customerAddress: event.target.value })} /></label>
              <label className="field"><span>ONT serial number</span><input value={draft.ontSn} onChange={(event) => setDraft({ ...draft, ontSn: event.target.value })} /></label>
              <label className="field"><span>ONT MAC</span><input value={draft.ontMac} onChange={(event) => setDraft({ ...draft, ontMac: event.target.value })} /></label>
              <label className="field"><span>WAN mode</span><select value={draft.wanMode} onChange={(event) => setDraft({ ...draft, wanMode: event.target.value })}><option value="">Not set</option><option value="pppoe">PPPoE</option><option value="ipoe">IPoE</option><option value="static">Static IP</option></select></label>
              <label className="field"><span>S-VLAN</span><input type="number" value={draft.svlan} onChange={(event) => setDraft({ ...draft, svlan: event.target.value })} /></label>
              <label className="field"><span>C-VLAN</span><input type="number" value={draft.cvlan} onChange={(event) => setDraft({ ...draft, cvlan: event.target.value })} /></label>
              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setDetailsOrder(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={busy === detailsOrder.id}>Save details</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {installOrder && (
        <div className="modal-backdrop" onClick={() => setInstallOrder(null)}>
          <div className="form-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="eyebrow">ORDER {installOrder.circuitId}</div>
                <h2>Installation proof</h2>
              </div>
              <button className="icon-button" aria-label="Close" onClick={() => setInstallOrder(null)}>
                <X size={17} />
              </button>
            </div>
            <form onSubmit={submitInstall} className="modal-form">
              <label className="field"><span>OPM reading (dBm)</span><input type="number" step="0.01" value={installDraft.opmDbm} onChange={(event) => setInstallDraft({ ...installDraft, opmDbm: event.target.value })} placeholder="-21.50" /></label>
              <label className="field"><span>Installation photo URL</span><input value={installDraft.photoUrl} onChange={(event) => setInstallDraft({ ...installDraft, photoUrl: event.target.value })} placeholder="https://…" /></label>
              <label className="field"><span>Note</span><input value={installDraft.note} onChange={(event) => setInstallDraft({ ...installDraft, note: event.target.value })} placeholder="Patched port, ODP photo captured" /></label>
              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setInstallOrder(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={busy === installOrder.id}>
                  <Clock3 size={15} /> Submit for ISP QC
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
