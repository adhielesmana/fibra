import { useState, type FormEvent, type ReactNode } from "react";
import {
  Activity,
  Check,
  CircleDollarSign,
  Layers3,
  MapPin,
  Network,
  Plus,
  X,
} from "lucide-react";
import "./_group.css";
import "./Refresh.css";

type StatusValue = "active" | "maintenance" | "offline";
type PriceScope = "group" | "odp" | "port";

type Port = {
  id: string;
  portNumber: number;
  status: "available" | "occupied";
  effectivePrice: number | null;
  currency: string;
  effectivePriceScope: PriceScope | null;
};
type Odp = {
  id: string;
  name: string;
  code: string;
  demarcationId: string;
  city: string;
  address: string;
  capacity: number;
  availablePorts: number;
  status: StatusValue;
  ports: Port[];
};
type Demarcation = {
  id: string;
  name: string;
  code: string;
  city: string;
  address: string;
};
type OdpGroup = {
  id: string;
  name: string;
  description: string;
  demarcationIds: string[];
  odpIds: string[];
  monthlyPrice: number | null;
  currency: string;
};
type InventoryData = {
  odps: Odp[];
  demarcations: Demarcation[];
  groups: OdpGroup[];
};
type InventoryForm = "demarc" | "odp" | "group" | "price" | null;

const initialInventory: InventoryData = {
  demarcations: [
    {
      id: "demarc-jkt-selatan",
      name: "Kemang Central",
      code: "DEM-JKS-01",
      city: "Jakarta Selatan",
      address: "Jl. Kemang Raya 12",
    },
    {
      id: "demarc-jkt-pusat",
      name: "Sudirman Hub",
      code: "DEM-JKP-02",
      city: "Jakarta Pusat",
      address: "Jl. Jenderal Sudirman Kav. 52",
    },
    {
      id: "demarc-depok",
      name: "Margonda Exchange",
      code: "DEM-DPK-01",
      city: "Depok",
      address: "Jl. Margonda Raya 88",
    },
  ],
  odps: [
    {
      id: "odp-kmg-018",
      name: "Kemang / 018",
      code: "ODP-KMG-018",
      demarcationId: "demarc-jkt-selatan",
      city: "Jakarta Selatan",
      address: "Jl. Kemang Timur No. 18",
      capacity: 16,
      availablePorts: 9,
      status: "active",
      ports: [
        { id: "port-kmg-018-01", portNumber: 1, status: "occupied", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
        { id: "port-kmg-018-02", portNumber: 2, status: "occupied", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
        { id: "port-kmg-018-03", portNumber: 3, status: "occupied", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
        { id: "port-kmg-018-04", portNumber: 4, status: "occupied", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
        { id: "port-kmg-018-05", portNumber: 5, status: "occupied", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
        { id: "port-kmg-018-06", portNumber: 6, status: "occupied", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
        { id: "port-kmg-018-07", portNumber: 7, status: "occupied", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
        { id: "port-kmg-018-08", portNumber: 8, status: "available", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
        { id: "port-kmg-018-09", portNumber: 9, status: "available", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
        { id: "port-kmg-018-10", portNumber: 10, status: "available", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
        { id: "port-kmg-018-11", portNumber: 11, status: "available", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
        { id: "port-kmg-018-12", portNumber: 12, status: "available", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
        { id: "port-kmg-018-13", portNumber: 13, status: "available", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
        { id: "port-kmg-018-14", portNumber: 14, status: "available", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
        { id: "port-kmg-018-15", portNumber: 15, status: "available", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
        { id: "port-kmg-018-16", portNumber: 16, status: "available", effectivePrice: 275000, currency: "IDR", effectivePriceScope: "group" },
      ],
    },
    {
      id: "odp-blm-006",
      name: "Blok M / 006",
      code: "ODP-BLM-006",
      demarcationId: "demarc-jkt-selatan",
      city: "Jakarta Selatan",
      address: "Jl. Melawai 6",
      capacity: 8,
      availablePorts: 3,
      status: "maintenance",
      ports: [
        { id: "port-blm-006-01", portNumber: 1, status: "occupied", effectivePrice: 260000, currency: "IDR", effectivePriceScope: "odp" },
        { id: "port-blm-006-02", portNumber: 2, status: "occupied", effectivePrice: 260000, currency: "IDR", effectivePriceScope: "odp" },
        { id: "port-blm-006-03", portNumber: 3, status: "occupied", effectivePrice: 260000, currency: "IDR", effectivePriceScope: "odp" },
        { id: "port-blm-006-04", portNumber: 4, status: "occupied", effectivePrice: 260000, currency: "IDR", effectivePriceScope: "odp" },
        { id: "port-blm-006-05", portNumber: 5, status: "occupied", effectivePrice: 260000, currency: "IDR", effectivePriceScope: "odp" },
        { id: "port-blm-006-06", portNumber: 6, status: "available", effectivePrice: 260000, currency: "IDR", effectivePriceScope: "odp" },
        { id: "port-blm-006-07", portNumber: 7, status: "available", effectivePrice: 260000, currency: "IDR", effectivePriceScope: "odp" },
        { id: "port-blm-006-08", portNumber: 8, status: "available", effectivePrice: 260000, currency: "IDR", effectivePriceScope: "odp" },
      ],
    },
    {
      id: "odp-sdr-024",
      name: "Sudirman / 024",
      code: "ODP-SDR-024",
      demarcationId: "demarc-jkt-pusat",
      city: "Jakarta Pusat",
      address: "Jl. Bendungan Hilir 24",
      capacity: 16,
      availablePorts: 13,
      status: "active",
      ports: [
        { id: "port-sdr-024-01", portNumber: 1, status: "occupied", effectivePrice: 315000, currency: "IDR", effectivePriceScope: "port" },
        { id: "port-sdr-024-02", portNumber: 2, status: "occupied", effectivePrice: 290000, currency: "IDR", effectivePriceScope: "odp" },
        { id: "port-sdr-024-03", portNumber: 3, status: "occupied", effectivePrice: 290000, currency: "IDR", effectivePriceScope: "odp" },
        ...Array.from({ length: 13 }, (_, i) => ({
          id: `port-sdr-024-${String(i + 4).padStart(2, "0")}`,
          portNumber: i + 4,
          status: "available" as const,
          effectivePrice: 290000,
          currency: "IDR",
          effectivePriceScope: "odp" as const,
        })),
      ],
    },
    {
      id: "odp-mrg-011",
      name: "Margonda / 011",
      code: "ODP-MRG-011",
      demarcationId: "demarc-depok",
      city: "Depok",
      address: "Jl. Margonda Raya 11",
      capacity: 8,
      availablePorts: 6,
      status: "offline",
      ports: Array.from({ length: 8 }, (_, i) => ({
        id: `port-mrg-011-${String(i + 1).padStart(2, "0")}`,
        portNumber: i + 1,
        status: i < 2 ? "occupied" as const : "available" as const,
        effectivePrice: 245000,
        currency: "IDR",
        effectivePriceScope: "group" as const,
      })),
    },
  ],
  groups: [
    {
      id: "group-selatan",
      name: "South Jakarta Residential",
      description: "FTTH coverage across Kemang and nearby residential blocks",
      demarcationIds: ["demarc-jkt-selatan"],
      odpIds: ["odp-kmg-018", "odp-blm-006"],
      monthlyPrice: 275000,
      currency: "IDR",
    },
    {
      id: "group-central",
      name: "Central Business District",
      description: "Business-grade last mile around Sudirman",
      demarcationIds: ["demarc-jkt-pusat"],
      odpIds: ["odp-sdr-024"],
      monthlyPrice: 315000,
      currency: "IDR",
    },
    {
      id: "group-depok",
      name: "Depok Corridor",
      description: "Residential fiber coverage along Margonda",
      demarcationIds: ["demarc-depok"],
      odpIds: ["odp-mrg-011"],
      monthlyPrice: null,
      currency: "IDR",
    },
  ],
};

function Btn({
  children,
  onClick,
  variant = "primary",
  type = "button",
  disabled = false,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "outline" | "quiet" | "danger";
  type?: "button" | "submit";
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`btn btn-${variant} ${className}`}
    >
      {children}
    </button>
  );
}

function SectionTitle({
  eyebrow,
  title,
  detail,
  right,
}: {
  eyebrow: string;
  title: string;
  detail?: string;
  right?: ReactNode;
}) {
  return (
    <div className="section-title">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        {detail && <p>{detail}</p>}
      </div>
      {right && <div className="section-actions">{right}</div>}
    </div>
  );
}

function Status({ value }: { value: string }) {
  return (
    <span className={`status status-${value}`}>
      {value.replace("_", " ")}
    </span>
  );
}

function money(amount: number | null | undefined, currency = "IDR") {
  if (amount == null) return "—";
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function Empty({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="state-panel">
      <div className="state-icon">
        <Network size={20} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function Current() {
  const [inventory, setInventory] = useState(initialInventory);
  const [tab, setTab] = useState<"odps" | "demarcations" | "groups" | "prices">("odps");
  const [form, setForm] = useState<InventoryForm>(null);
  const [priceScope, setPriceScope] = useState<PriceScope>("group");
  const [notice, setNotice] = useState("");
  const [capacityDraft, setCapacityDraft] = useState<Record<string, string>>({});

  const done = () => {
    setForm(null);
    setNotice("Saved to provider inventory");
    window.setTimeout(() => setNotice(""), 2800);
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    if (form === "demarc") {
      const newDemarcation: Demarcation = {
        id: `demarc-${Date.now()}`,
        name: String(d.get("name")),
        code: String(d.get("code")),
        city: String(d.get("city")),
        address: String(d.get("address") || ""),
      };
      setInventory((current) => ({
        ...current,
        demarcations: [...current.demarcations, newDemarcation],
      }));
    }
    if (form === "odp") {
      const capacity = Number(d.get("capacity"));
      const id = `odp-${Date.now()}`;
      setInventory((current) => ({
        ...current,
        odps: [
          ...current.odps,
          {
            id,
            name: String(d.get("name")),
            code: String(d.get("code")),
            demarcationId: String(d.get("demarcationId")),
            city: String(d.get("city")),
            address: String(d.get("address") || ""),
            capacity,
            availablePorts: capacity,
            status: "active",
            ports: Array.from({ length: capacity }, (_, i) => ({
              id: `${id}-port-${i + 1}`,
              portNumber: i + 1,
              status: "available" as const,
              effectivePrice: null,
              currency: "IDR",
              effectivePriceScope: null,
            })),
          },
        ],
      }));
    }
    if (form === "group") {
      setInventory((current) => ({
        ...current,
        groups: [
          ...current.groups,
          {
            id: `group-${Date.now()}`,
            name: String(d.get("name")),
            description: String(d.get("description") || ""),
            demarcationIds: d.getAll("demarcationIds").map(String),
            odpIds: d.getAll("odpIds").map(String),
            monthlyPrice: null,
            currency: "IDR",
          },
        ],
      }));
    }
    if (form === "price") {
      const scope = String(d.get("scope")) as PriceScope;
      const targetId = String(d.get("targetId"));
      const monthlyPrice = Number(d.get("monthlyPrice"));
      setInventory((current) => {
        if (scope === "group") {
          return {
            ...current,
            groups: current.groups.map((g) =>
              g.id === targetId ? { ...g, monthlyPrice } : g,
            ),
          };
        }
        return {
          ...current,
          odps: current.odps.map((odp) => {
            if (scope === "odp" && odp.id === targetId) {
              return {
                ...odp,
                ports: odp.ports.map((port) => ({
                  ...port,
                  effectivePrice: monthlyPrice,
                  currency: "IDR",
                  effectivePriceScope: "odp",
                })),
              };
            }
            if (scope === "port") {
              return {
                ...odp,
                ports: odp.ports.map((port) =>
                  port.id === targetId
                    ? { ...port, effectivePrice: monthlyPrice, currency: "IDR", effectivePriceScope: "port" }
                    : port,
                ),
              };
            }
            return odp;
          }),
        };
      });
    }
    done();
  };

  const updateCapacity = (odp: Odp) => {
    const capacity = Number(capacityDraft[odp.id] ?? odp.capacity);
    setInventory((current) => ({
      ...current,
      odps: current.odps.map((item) => {
        if (item.id !== odp.id) return item;
        const occupied = item.capacity - item.availablePorts;
        const ports = Array.from({ length: capacity }, (_, i) => {
          const prior = item.ports.find((port) => port.portNumber === i + 1);
          return prior ?? {
            id: `${item.id}-port-${i + 1}`,
            portNumber: i + 1,
            status: "available" as const,
            effectivePrice: null,
            currency: "IDR",
            effectivePriceScope: null,
          };
        });
        return {
          ...item,
          capacity,
          availablePorts: Math.max(0, capacity - occupied),
          ports,
        };
      }),
    }));
    done();
  };

  const updateStatus = (odpId: string, status: StatusValue) => {
    setInventory((current) => ({
      ...current,
      odps: current.odps.map((item) => item.id === odpId ? { ...item, status } : item),
    }));
    done();
  };

  const tabs = [
    { id: "odps", label: "ODPs", count: inventory.odps.length },
    { id: "demarcations", label: "Demarcations", count: inventory.demarcations.length },
    { id: "groups", label: "Groups", count: inventory.groups.length },
    { id: "prices", label: "Price rules" },
  ];

  return (
    <main className="fibra-inventory">
      <div className="fibra-topline">
        <div className="fibra-brand">
          <span className="fibra-mark"><Network size={17} strokeWidth={2.2} /></span>
          <span className="fibra-wordmark">fibra<span>.</span></span>
          <span className="brand-divider" />
          <span className="brand-context">PROVIDER CONSOLE</span>
        </div>
        <div className="workspace-context">
          <span className="workspace-signal"><Activity size={13} /> NETWORK LIVE</span>
          <span className="workspace-name">Nusantara Fiberworks</span>
          <span className="verified-badge"><Check size={12} /> Verified</span>
        </div>
      </div>
      <SectionTitle
        eyebrow="JAKARTA METRO  /  PROVIDER OPERATIONS"
        title="Access inventory"
        detail="A live view of your handoff points, port capacity, and commercial terms."
        right={
          <Btn onClick={() => setForm(tab === "demarcations" ? "demarc" : tab === "groups" ? "group" : tab === "prices" ? "price" : "odp")}>
            <Plus size={16} /> Add {tab === "demarcations" ? "demarcation" : tab === "groups" ? "group" : tab === "prices" ? "price rule" : "ODP"}
          </Btn>
        }
      />
      <div className="inventory-summary">
        <div><span className="summary-icon"><Network size={17} /></span><div><small>Published ODPs</small><b>{inventory.odps.length}</b></div></div>
        <div><span className="summary-icon"><MapPin size={17} /></span><div><small>Demarcations</small><b>{inventory.demarcations.length}</b></div></div>
        <div><span className="summary-icon"><Layers3 size={17} /></span><div><small>ODP groups</small><b>{inventory.groups.length}</b></div></div>
        <div className="summary-status"><span className="live-pulse" /> Inventory synced</div>
      </div>
      <div className="tab-row">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id as typeof tab)} className={`tab-button ${tab === t.id ? "tab-active" : ""}`}>
            {t.label}{t.count !== undefined && <span>{t.count}</span>}
          </button>
        ))}
      </div>
      <div className="panel inventory-panel">
        {tab === "odps" && (inventory.odps.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>ODP / CODE</th><th>LOCATION</th><th>DEMARCATION</th><th>PORTS</th><th>STATUS</th><th>CAPACITY / STATUS</th></tr></thead>
              <tbody>
                {inventory.odps.map((o) => (
                  <tr key={o.id} data-testid={`row-odp-${o.id}`}>
                    <td><b>{o.name}</b><small className="table-sub font-mono">{o.code}</small></td>
                    <td>{o.city}<small className="table-sub">{o.address || "Address not set"}</small></td>
                    <td>{inventory.demarcations.find((d) => d.id === o.demarcationId)?.name || "—"}</td>
                    <td><div className="port-cell"><b>{o.availablePorts}</b><span>/ {o.capacity} open</span><div className="capacity-bar"><i style={{ width: `${o.capacity ? Math.max(4, o.availablePorts / o.capacity * 100) : 0}%` }} /></div></div></td>
                    <td><Status value={o.status} /></td>
                    <td>
                      <div className="inventory-edit">
                        <div className="capacity-edit">
                          <input aria-label={`Capacity for ${o.name}`} data-testid={`input-capacity-${o.id}`} type="number" min={Math.max(1, o.capacity - o.availablePorts)} max="512" value={capacityDraft[o.id] ?? String(o.capacity)} onChange={(e) => setCapacityDraft((current) => ({ ...current, [o.id]: e.target.value }))} />
                          <button disabled={Number(capacityDraft[o.id] ?? o.capacity) === o.capacity} onClick={() => updateCapacity(o)}>Save</button>
                        </div>
                        <select className="table-select" aria-label={`Update ${o.name} status`} value={o.status} onChange={(e) => updateStatus(o.id, e.target.value as StatusValue)}>
                          <option value="active">Active</option><option value="maintenance">Maintenance</option><option value="offline">Offline</option>
                        </select>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty title="No ODPs published" description="Add your first optical distribution point to make capacity discoverable." action={<Btn onClick={() => setForm("odp")}><Plus size={15} /> Add ODP</Btn>} />)}
        {tab === "demarcations" && (inventory.demarcations.length ? (
          <div className="demarc-grid">{inventory.demarcations.map((x) => <article key={x.id} className="demarc-card"><div className="demarc-card-icon"><MapPin size={18} /></div><div className="eyebrow">{x.code}</div><h3>{x.name}</h3><p>{x.city}{x.address ? ` · ${x.address}` : ""}</p><span>{inventory.odps.filter((o) => o.demarcationId === x.id).length || 0} ODPs connected</span></article>)}</div>
        ) : <Empty title="No demarcation points" description="Create a handoff point to organize ODPs by network location." action={<Btn onClick={() => setForm("demarc")}><Plus size={15} /> Add demarcation</Btn>} />)}
        {tab === "groups" && (inventory.groups.length ? (
          <div className="groups-list">{inventory.groups.map((g) => <article key={g.id} className="group-row"><span className="group-glyph"><Layers3 size={18} /></span><div className="group-main"><b>{g.name}</b><p>{g.description || "No description"} · {g.odpIds.length} ODPs</p></div><span className="group-locations">{g.demarcationIds.length} demarcations</span><b>{money(g.monthlyPrice, g.currency || "IDR")}</b></article>)}</div>
        ) : <Empty title="No ODP groups" description="Group network points to organize coverage and apply shared prices." action={<Btn onClick={() => setForm("group")}><Plus size={15} /> Create group</Btn>} />)}
        {tab === "prices" && (
          <div className="price-content">
            <div className="price-intro"><div className="price-icon"><CircleDollarSign size={21} /></div><div><h3>Recurring price rules</h3><p>Set group, ODP or particular-port prices. ISPs see the highest-priority effective price for each port.</p></div><Btn variant="outline" onClick={() => setForm("price")}><Plus size={15} /> Add rule</Btn></div>
            {inventory.groups.filter((g) => g.monthlyPrice != null).map((g) => <div className="price-row" key={`g-${g.id}`}><span className="price-scope">GROUP</span><b>{g.name}</b><span>{g.odpIds.length} ODPs</span><strong>{money(g.monthlyPrice, g.currency || "IDR")}<small> / month</small></strong></div>)}
            {inventory.odps.flatMap((o) => {
              const odpRule = o.ports.find((p) => p.effectivePriceScope === "odp");
              const portRules = o.ports.filter((p) => p.effectivePriceScope === "port");
              return [
                ...(odpRule ? [<div className="price-row" key={`odp-${o.id}`}><span className="price-scope">ODP</span><b>{o.name}</b><span>{o.capacity} ports</span><strong>{money(odpRule.effectivePrice, odpRule.currency || "IDR")}<small> / month</small></strong></div>] : []),
                ...portRules.map((p) => <div className="price-row" key={`port-${p.id}`}><span className="price-scope">PORT</span><b>{o.name} · Port {String(p.portNumber).padStart(2, "0")}</b><span>Individual override</span><strong>{money(p.effectivePrice, p.currency || "IDR")}<small> / month</small></strong></div>),
              ];
            })}
            {!inventory.groups.some((g) => g.monthlyPrice != null) && !inventory.odps.some((o) => o.ports.some((p) => p.effectivePriceScope === "odp" || p.effectivePriceScope === "port")) && <Empty title="Price it clearly" description="Create group and ODP price rules so ISPs can see recurring costs before subscribing." />}
          </div>
        )}
      </div>
      {form && <div className="modal-backdrop" onClick={() => setForm(null)}><div className="form-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><div><div className="eyebrow">PROVIDER INVENTORY</div><h2>{form === "demarc" ? "New demarcation" : form === "odp" ? "Publish an ODP" : form === "group" ? "Create an ODP group" : "Set recurring price"}</h2></div><button className="icon-button" aria-label="Close form" onClick={() => setForm(null)}><X size={17} /></button></div>
        <form onSubmit={submit} className="modal-form">
          {form === "demarc" && <><label className="field"><span>Name</span><input name="name" required placeholder="e.g. Mission Central" /></label><label className="field"><span>Code</span><input name="code" required placeholder="e.g. DEM-SF-01" /></label><label className="field"><span>City</span><input name="city" required placeholder="Jakarta Selatan" /></label><label className="field"><span>Address</span><input name="address" placeholder="Street address" /></label><label className="field"><span>Latitude</span><input name="latitude" type="number" step="any" placeholder="-6.2608" /></label><label className="field"><span>Longitude</span><input name="longitude" type="number" step="any" placeholder="106.8132" /></label></>}
          {form === "odp" && <><label className="field"><span>ODP name</span><input name="name" required placeholder="e.g. Kemang / 018" /></label><label className="field"><span>ODP code</span><input name="code" required placeholder="e.g. ODP-KMG-018" /></label><label className="field"><span>Demarcation point</span><select name="demarcationId" required defaultValue=""><option value="" disabled>Select a demarcation</option>{inventory.demarcations.map((d) => <option value={d.id} key={d.id}>{d.name} · {d.city}</option>)}</select></label><label className="field"><span>City</span><input name="city" required placeholder="Jakarta Selatan" /></label><label className="field"><span>Address</span><input name="address" placeholder="Street address" /></label><label className="field"><span>Latitude</span><input name="latitude" type="number" step="any" placeholder="Optional" /></label><label className="field"><span>Longitude</span><input name="longitude" type="number" step="any" placeholder="Optional" /></label><label className="field"><span>Port capacity</span><input name="capacity" type="number" min="1" max="512" required placeholder="16" /></label></>}
          {form === "group" && <><label className="field"><span>Group name</span><input name="name" required placeholder="e.g. Mission District" /></label><label className="field"><span>Description</span><input name="description" placeholder="Coverage area or service notes" /></label><fieldset className="checkbox-group"><legend>Include demarcations</legend>{inventory.demarcations.map((d) => <label key={d.id}><input type="checkbox" name="demarcationIds" value={d.id} /> {d.name} · {d.city}</label>)}</fieldset><fieldset className="checkbox-group"><legend>Include ODPs</legend>{inventory.odps.map((o) => <label key={o.id}><input type="checkbox" name="odpIds" value={o.id} /> {o.name} · {o.city}</label>)}</fieldset></>}
          {form === "price" && <><label className="field"><span>Price scope</span><select name="scope" value={priceScope} onChange={(e) => setPriceScope(e.target.value as PriceScope)}><option value="group">Group</option><option value="odp">ODP</option><option value="port">Particular port</option></select></label><label className="field"><span>Target</span><select key={priceScope} name="targetId" required defaultValue=""><option value="" disabled>Select a target</option>{priceScope === "group" && <optgroup label="Groups">{inventory.groups.map((g) => <option value={g.id} key={`g-${g.id}`}>{g.name}</option>)}</optgroup>}{priceScope === "odp" && <optgroup label="ODPs">{inventory.odps.map((o) => <option value={o.id} key={`o-${o.id}`}>{o.name}</option>)}</optgroup>}{priceScope === "port" && <optgroup label="Ports">{inventory.odps.flatMap((o) => o.ports.map((p) => <option value={p.id} key={p.id}>{o.name} · Port {String(p.portNumber).padStart(2, "0")}</option>))}</optgroup>}</select></label><label className="field"><span>Monthly price (IDR)</span><input name="monthlyPrice" type="number" min="0" step="1" required placeholder="275000" /></label><input type="hidden" name="currency" value="IDR" /></>}
          <div className="modal-actions"><Btn variant="outline" onClick={() => setForm(null)}>Cancel</Btn><Btn type="submit">Save changes <Check size={15} /></Btn></div>
        </form>
      </div></div>}
      {notice && <div className="success-toast"><Check size={15} /> {notice}</div>}
    </main>
  );
}
