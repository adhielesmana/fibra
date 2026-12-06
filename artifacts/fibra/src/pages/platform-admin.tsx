import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Building2, Check, Pencil, RefreshCw, Search, ShieldCheck, Trash2, Wallet, X } from "lucide-react";
import { FiberMap, MapLegend, type MapPoint } from "@/components/fiber-map";
import "./platform-admin.css";

type Entity =
  | "organizations"
  | "memberships"
  | "demarcations"
  | "groups"
  | "odps"
  | "ports"
  | "priceRules"
  | "subscriptions"
  | "invoices"
  | "reminders"
  | "auditLogs";

type ResourceName = "organization" | "membership" | "demarcation" | "group" | "odp" | "port" | "priceRule" | "subscription" | "invoice" | "reminder";
type AdminRow = Record<string, unknown> & { id: string };
type AdminData = Record<Entity, AdminRow[]>;

const tabs: Array<{ id: Entity; label: string; entity?: ResourceName }> = [
  { id: "organizations", label: "Organizations", entity: "organization" },
  { id: "memberships", label: "Users", entity: "membership" },
  { id: "demarcations", label: "Demarcations", entity: "demarcation" },
  { id: "groups", label: "ODP groups", entity: "group" },
  { id: "odps", label: "ODPs", entity: "odp" },
  { id: "ports", label: "Ports", entity: "port" },
  { id: "priceRules", label: "Price rules", entity: "priceRule" },
  { id: "subscriptions", label: "Subscriptions", entity: "subscription" },
  { id: "invoices", label: "Invoices", entity: "invoice" },
  { id: "reminders", label: "Reminders", entity: "reminder" },
  { id: "auditLogs", label: "Admin activity" },
];

const titleFor: Record<Entity, string> = {
  organizations: "Organizations",
  memberships: "Workspace users",
  demarcations: "Demarcation points",
  groups: "ODP groups",
  odps: "ODPs",
  ports: "ODP ports",
  priceRules: "Price rules",
  subscriptions: "Subscriptions",
  invoices: "Invoices",
  reminders: "Invoice reminders",
  auditLogs: "Admin activity",
};

function text(value: unknown): string {
  if (value == null) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function byId(data: AdminData | undefined, entity: Entity, id: unknown, field = "name"): string {
  if (!data || typeof id !== "string") return text(id);
  const row = data[entity]?.find((item) => item.id === id);
  return row ? text(row[field]) : text(id);
}

function summary(entity: Entity, row: AdminRow, data?: AdminData): { primary: string; secondary: string } {
  switch (entity) {
    case "organizations":
      return { primary: text(row.name), secondary: text(row.kind) };
    case "memberships":
      return { primary: text(row.userId), secondary: `${byId(data, "organizations", row.organizationId)} · ${text(row.role)}` };
    case "demarcations":
      return { primary: text(row.name), secondary: `${text(row.code)} · ${text(row.city)} · ${byId(data, "organizations", row.providerOrganizationId)}` };
    case "groups":
      return { primary: text(row.name), secondary: `${byId(data, "organizations", row.providerOrganizationId)} · ${text(row.description)}` };
    case "odps":
      return { primary: text(row.name), secondary: `${text(row.code)} · ${text(row.city)} · ${byId(data, "organizations", row.providerOrganizationId)}` };
    case "ports":
      return { primary: `Port ${text(row.portNumber)}`, secondary: `${byId(data, "odps", row.odpId)} · ${text(row.status)}` };
    case "priceRules":
      return { primary: `${text(row.scope)} · ${text(row.monthlyPrice)} ${text(row.currency)}`, secondary: `Target ${text(row.targetId)}` };
    case "subscriptions":
      return { primary: `${byId(data, "ports", row.portId, "portNumber")} · ${text(row.status)}`, secondary: `${byId(data, "organizations", row.ispOrganizationId)} → ${byId(data, "organizations", row.providerOrganizationId)}` };
    case "invoices":
      return { primary: `${text(row.invoiceNumber)} · ${text(row.status)}`, secondary: `${text(row.amount)} ${text(row.currency)} · due ${text(row.dueDate)}` };
    case "reminders":
      return { primary: `${text(row.channel)} · ${text(row.sentAt)}`, secondary: `${text(row.note)}` };
    case "auditLogs":
      return { primary: `${text(row.action)} · ${text(row.entity)}`, secondary: `${text(row.actorUserId)} · ${text(row.createdAt)}` };
  }
}

async function requestAdminData(): Promise<AdminData> {
  const response = await fetch("/api/admin/data", { credentials: "same-origin" });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || "Could not load platform data.");
  }
  return response.json();
}

function editableFields(row: AdminRow): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).filter(([key]) => key !== "id" && key !== "createdAt"),
  );
}

export default function PlatformAdmin() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["platform-admin-data"], queryFn: requestAdminData });
  const [activeTab, setActiveTab] = useState<Entity>("organizations");
  const [filter, setFilter] = useState("");
  const [coverageProvider, setCoverageProvider] = useState("all");
  const [selected, setSelected] = useState<{ entity: ResourceName; row: AdminRow } | null>(null);
  const [draft, setDraft] = useState("");
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  const update = useMutation({
    mutationFn: async ({ entity, id, body }: { entity: ResourceName; id: string; body: Record<string, unknown> }) => {
      const response = await fetch(`/api/admin/resources/${entity}/${id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "The update could not be saved.");
      }
      return response.json();
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["platform-admin-data"] });
      setSelected(null);
      setFormError("");
      setNotice("Changes saved.");
    },
    onError: (error) => setFormError(error instanceof Error ? error.message : "The update could not be saved."),
  });

  const remove = useMutation({
    mutationFn: async ({ entity, id }: { entity: ResourceName; id: string }) => {
      const response = await fetch(`/api/admin/resources/${entity}/${id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "The record could not be deleted.");
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["platform-admin-data"] });
      setNotice("Record deleted.");
    },
    onError: (error) => setNotice(error instanceof Error ? error.message : "The record could not be deleted."),
  });

  const topUp = useMutation({
    mutationFn: async ({ id, amount, note }: { id: string; amount: number; note: string }) => {
      const response = await fetch(`/api/admin/wallets/${id}/topup`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ amount, note }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "The wallet top-up failed.");
      }
      return response.json() as Promise<{ balance: number }>;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["platform-admin-data"] });
      setNotice("Wallet topped up.");
    },
    onError: (error) => setNotice(error instanceof Error ? error.message : "The wallet top-up failed."),
  });

  const rows = query.data?.[activeTab] ?? [];
  const visibleRows = useMemo(() => {
    const search = filter.trim().toLowerCase();
    if (!search) return rows;
    return rows.filter((row) => JSON.stringify(row).toLowerCase().includes(search));
  }, [filter, rows]);
  const orgs = query.data?.organizations ?? [];
  const providers = orgs.filter((org) => org.kind === "provider").length;
  const isps = orgs.filter((org) => org.kind === "isp").length;
  const providerOrgs = orgs.filter((org) => org.kind === "provider");
  const providerNames = new Map(orgs.map((org) => [String(org.id), String(org.name)]));
  const portCounts = new Map<string, { total: number; available: number }>();
  for (const port of query.data?.ports ?? []) {
    const key = String(port.odpId);
    const entry = portCounts.get(key) ?? { total: 0, available: 0 };
    entry.total += 1;
    if (port.status === "IDLE") entry.available += 1;
    portCounts.set(key, entry);
  }
  const coveragePoints: MapPoint[] = (query.data?.odps ?? [])
    .filter((row) => row.latitude != null && row.longitude != null)
    .filter((row) => coverageProvider === "all" || String(row.providerOrganizationId) === coverageProvider)
    .map((row) => {
      const counts = portCounts.get(String(row.id));
      return {
        id: String(row.id),
        lat: Number(row.latitude),
        lng: Number(row.longitude),
        title: String(row.name),
        subtitle: `${String(row.code)} · ${String(row.city)}`,
        providerName: providerNames.get(String(row.providerOrganizationId)) ?? "Unknown provider",
        availablePorts: counts?.available,
        totalPorts: counts?.total,
        status: String(row.status),
        price: null,
        currency: "IDR",
      };
    });

  const openEditor = (entity: ResourceName, row: AdminRow) => {
    setSelected({ entity, row });
    setDraft(JSON.stringify(editableFields(row), null, 2));
    setFormError("");
  };

  const submitUpdate = (event: FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    try {
      const parsed: unknown = JSON.parse(draft);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Enter a JSON object of editable fields.");
      }
      update.mutate({ entity: selected.entity, id: selected.row.id, body: parsed as Record<string, unknown> });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Check the JSON fields.");
    }
  };

  const confirmDelete = (entity: ResourceName, row: AdminRow) => {
    const label = summary(activeTab, row, query.data).primary;
    const cascadeNotice =
      entity === "organization"
        ? "Deleting an organization also removes its inventory, memberships, subscriptions, invoices, and reminders."
        : entity === "odp" || entity === "port" || entity === "demarcation"
          ? "Related subscriptions and invoices will also be removed where required."
          : "This action cannot be undone.";
    if (!window.confirm(`Delete ${label}?\n\n${cascadeNotice}\n\nAdmin activity records are retained.`)) return;
    remove.mutate({ entity, id: row.id });
  };

  return (
    <div className="platform-admin">
      <div className="admin-heading">
        <div>
          <div className="admin-eyebrow"><ShieldCheck size={15} /> PLATFORM CONTROL</div>
          <h1>Fibra administration.</h1>
          <p>Review every provider, ISP, network record, subscription and invoice.</p>
        </div>
        <button className="admin-refresh" onClick={() => void query.refetch()} disabled={query.isFetching}>
          <RefreshCw size={15} className={query.isFetching ? "admin-spinning" : ""} />
          Refresh
        </button>
      </div>

      <div className="admin-stat-grid">
        <article><Building2 size={18} /><span>Organizations</span><b>{orgs.length}</b></article>
        <article><span>Providers</span><b>{providers}</b></article>
        <article><span>ISPs</span><b>{isps}</b></article>
        <article><span>ODPs</span><b>{query.data?.odps.length ?? "—"}</b></article>
        <article><span>Subscriptions</span><b>{query.data?.subscriptions.length ?? "—"}</b></article>
        <article><span>Invoices</span><b>{query.data?.invoices.length ?? "—"}</b></article>
      </div>

      <div className="admin-coverage">
        <div className="coverage-toolbar">
          <div><b>ODP coverage map</b> <span>{coveragePoints.length} mapped ODPs</span></div>
          <select value={coverageProvider} onChange={(event) => setCoverageProvider(event.target.value)} aria-label="Filter coverage by provider">
            <option value="all">All providers</option>
            {providerOrgs.map((org) => <option key={String(org.id)} value={String(org.id)}>{String(org.name)}</option>)}
          </select>
        </div>
        <FiberMap points={coveragePoints} height={420} emptyLabel="No ODPs with map coordinates for this provider yet." />
        <MapLegend providers={coveragePoints.map((point) => point.providerName ?? "")} />
      </div>

      <div className="admin-warning">
        <AlertTriangle size={17} />
        <span>Edits affect live tenant data. Deleting an organization or network asset can also remove dependent subscriptions and invoices.</span>
      </div>

      <div className="admin-workspace panel">
        <div className="admin-toolbar">
          <div className="admin-tabs" role="tablist" aria-label="Platform records">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                className={activeTab === tab.id ? "admin-tab admin-tab-active" : "admin-tab"}
                onClick={() => { setActiveTab(tab.id); setFilter(""); }}
              >
                {tab.label}
                {query.data && <small>{query.data[tab.id].length}</small>}
              </button>
            ))}
          </div>
          <label className="admin-search">
            <Search size={16} />
            <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder={`Search ${titleFor[activeTab].toLowerCase()}`} />
          </label>
        </div>

        {query.isLoading ? (
          <div className="admin-empty">Loading all platform records…</div>
        ) : query.isError ? (
          <div className="admin-empty admin-error">{query.error.message}</div>
        ) : !visibleRows.length ? (
          <div className="admin-empty">No {titleFor[activeTab].toLowerCase()} match this view.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>RECORD</th><th>ID</th><th>CREATED</th><th>ACTIONS</th></tr></thead>
              <tbody>
                {visibleRows.map((row) => {
                  const item = summary(activeTab, row, query.data);
                  const editable = tabs.find((tab) => tab.id === activeTab)?.entity;
                  return (
                    <tr key={row.id}>
                      <td><b>{item.primary}</b><small>{item.secondary}</small></td>
                      <td><code>{row.id}</code></td>
                      <td>{text(row.createdAt ?? row.sentAt)}</td>
                      <td>
                        <div className="admin-actions">
                          {editable === "organization" && <button disabled={topUp.isPending} onClick={() => {
                            const raw = window.prompt(`Wallet top-up amount (IDR) for ${item.primary}`);
                            if (!raw) return;
                            const amount = Number(raw);
                            if (!Number.isFinite(amount) || amount <= 0) {
                              setNotice("Enter a positive top-up amount.");
                              return;
                            }
                            topUp.mutate({ id: row.id, amount, note: `Manual top-up for ${item.primary}` });
                          }}><Wallet size={14} /> Top up</button>}
                          {editable && <button aria-label={`Edit ${item.primary}`} onClick={() => openEditor(editable, row)}><Pencil size={14} /> Edit</button>}
                          {editable && <button className="admin-delete" aria-label={`Delete ${item.primary}`} disabled={remove.isPending} onClick={() => confirmDelete(editable, row)}><Trash2 size={14} /> Delete</button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {notice && <div className="admin-notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notification"><X size={14} /></button></div>}

      {selected && (
        <div className="admin-modal-backdrop" onClick={() => setSelected(null)}>
          <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-edit-title" onClick={(event) => event.stopPropagation()}>
            <div className="admin-modal-heading">
              <div><div className="admin-eyebrow">SUPERADMIN EDITOR</div><h2 id="admin-edit-title">Edit {titleFor[activeTab].toLowerCase()} record</h2></div>
              <button className="admin-icon-button" onClick={() => setSelected(null)} aria-label="Close editor"><X size={18} /></button>
            </div>
            <p>Change the JSON fields below. Record ID and creation time are read-only. Group links can be changed with <code>demarcationIds</code> and <code>odpIds</code>.</p>
            <form onSubmit={submitUpdate}>
              <textarea className="admin-json-editor" value={draft} onChange={(event) => setDraft(event.target.value)} spellCheck={false} rows={18} aria-label="Record fields as JSON" />
              {formError && <div className="admin-form-error" role="alert">{formError}</div>}
              <div className="admin-modal-actions">
                <button type="button" className="admin-cancel" onClick={() => setSelected(null)}>Cancel</button>
                <button type="submit" className="admin-save" disabled={update.isPending}><Check size={15} /> {update.isPending ? "Saving…" : "Save changes"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
