import { useMemo, useState, type CSSProperties, type FormEvent } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  Check,
  ChevronDown,
  CircleDollarSign,
  Compass,
  FileText,
  Layers3,
  LocateFixed,
  MapPin,
  MoreHorizontal,
  Network,
  Plus,
  Search,
  Settings2,
  Signal,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import "./InventoryRail.css";

type Port = { id: string; number: number; status: "available" | "occupied"; price: number };
type Odp = {
  id: string;
  name: string;
  code: string;
  city: string;
  address: string;
  capacity: number;
  status: "active" | "maintenance" | "offline";
  ports: Port[];
  demarc: string;
  latitude: number;
  longitude: number;
  group: string;
};
type Demarcation = { name: string; city: string; latitude: number; longitude: number };

const demarcations: Demarcation[] = [
  { name: "Kemang Central", city: "Jakarta Selatan", latitude: -6.2482, longitude: 106.8057 },
  { name: "Sudirman Hub", city: "Jakarta Pusat", latitude: -6.2192, longitude: 106.8126 },
  { name: "Margonda Exchange", city: "Depok", latitude: -6.3675, longitude: 106.8298 },
];

const seed: Odp[] = [
  {
    id: "kmg",
    name: "Kemang / 018",
    code: "ODP-KMG-018",
    city: "Jakarta Selatan",
    address: "Jl. Kemang Timur No. 18",
    capacity: 16,
    status: "active",
    demarc: "Kemang Central",
    latitude: -6.255,
    longitude: 106.814,
    group: "South Jakarta Residential",
    ports: Array.from({ length: 16 }, (_, i) => ({ id: `kmg-${i}`, number: i + 1, status: i < 7 ? "occupied" : "available", price: 275000 })),
  },
  {
    id: "blm",
    name: "Blok M / 006",
    code: "ODP-BLM-006",
    city: "Jakarta Selatan",
    address: "Jl. Melawai 6",
    capacity: 8,
    status: "maintenance",
    demarc: "Kemang Central",
    latitude: -6.2435,
    longitude: 106.799,
    group: "South Jakarta Residential",
    ports: Array.from({ length: 8 }, (_, i) => ({ id: `blm-${i}`, number: i + 1, status: i < 5 ? "occupied" : "available", price: 260000 })),
  },
  {
    id: "sdr",
    name: "Sudirman / 024",
    code: "ODP-SDR-024",
    city: "Jakarta Pusat",
    address: "Jl. Bendungan Hilir 24",
    capacity: 16,
    status: "active",
    demarc: "Sudirman Hub",
    latitude: -6.224,
    longitude: 106.81,
    group: "Central Business District",
    ports: Array.from({ length: 16 }, (_, i) => ({ id: `sdr-${i}`, number: i + 1, status: i < 3 ? "occupied" : "available", price: i === 0 ? 315000 : 290000 })),
  },
  {
    id: "mrg",
    name: "Margonda / 011",
    code: "ODP-MRG-011",
    city: "Depok",
    address: "Jl. Margonda Raya 11",
    capacity: 8,
    status: "offline",
    demarc: "Margonda Exchange",
    latitude: -6.3702,
    longitude: 106.832,
    group: "Depok Corridor",
    ports: Array.from({ length: 8 }, (_, i) => ({ id: `mrg-${i}`, number: i + 1, status: i < 2 ? "occupied" : "available", price: 245000 })),
  },
];

const nav = [
  { label: "ODP inventory", icon: Network },
  { label: "Demarcations", icon: MapPin },
  { label: "Coverage groups", icon: Layers3 },
  { label: "Price rules", icon: CircleDollarSign },
];

const money = (n: number) => new Intl.NumberFormat("en", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
}).format(n);

const bounds = { north: -6.19, south: -6.395, west: 106.787, east: 106.842 };

function project(latitude: number, longitude: number) {
  return {
    x: 110 + ((longitude - bounds.west) / (bounds.east - bounds.west)) * 760,
    y: 48 + ((bounds.north - latitude) / (bounds.north - bounds.south)) * 510,
  };
}

export function InventoryRail() {
  const [items, setItems] = useState(seed);
  const [active, setActive] = useState("kmg");
  const [section, setSection] = useState("ODP inventory");
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("All locations");
  const [statusFilter, setStatusFilter] = useState("All status");
  const [mapMode, setMapMode] = useState<"split" | "map">("split");
  const [showDemarcations, setShowDemarcations] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [showAdd, setShowAdd] = useState(false);
  const [saved, setSaved] = useState(false);
  const [formError, setFormError] = useState("");
  const selected = items.find((item) => item.id === active) ?? items[0];
  const open = selected?.ports.filter((port) => port.status === "available").length ?? 0;
  const cities = useMemo(() => ["All locations", ...new Set(items.map((item) => item.city))], [items]);
  const filtered = useMemo(() => items.filter((item) => {
    const matchesSearch = `${item.name} ${item.code} ${item.city} ${item.demarc} ${item.group}`.toLowerCase().includes(query.toLowerCase());
    const matchesCity = city === "All locations" || item.city === city;
    const matchesStatus = statusFilter === "All status" || item.status === statusFilter.toLowerCase();
    return matchesSearch && matchesCity && matchesStatus;
  }), [items, query, city, statusFilter]);
  const allPorts = items.reduce((count, item) => count + item.ports.length, 0);
  const availablePorts = items.reduce((count, item) => count + item.ports.filter((port) => port.status === "available").length, 0);
  const occupiedValue = items.reduce((total, item) => total + item.ports.filter((port) => port.status === "occupied").reduce((sum, port) => sum + port.price, 0), 0);
  const visibleDemarcations = demarcations.filter((demarcation) => filtered.some((item) => item.demarc === demarcation.name));

  const togglePort = (id: string) => setItems((current) => current.map((item) => item.id === active
    ? { ...item, ports: item.ports.map((port) => port.id === id ? { ...port, status: port.status === "available" ? "occupied" : "available" } : port) }
    : item));

  const addOdp = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const code = String(data.get("code") ?? "").trim().toUpperCase();
    const nextDemarc = String(data.get("demarc") ?? demarcations[0]!.name);
    const latitude = Number(data.get("latitude"));
    const longitude = Number(data.get("longitude"));
    const capacity = Math.max(1, Math.min(64, Number(data.get("capacity")) || 8));
    if (items.some((item) => item.code.toLowerCase() === code.toLowerCase())) {
      setFormError("That ODP code is already in the inventory.");
      return;
    }
    const demarc = demarcations.find((item) => item.name === nextDemarc) ?? demarcations[0]!;
    const id = `new-${Date.now()}`;
    const item: Odp = {
      id,
      name,
      code,
      city: String(data.get("city") ?? "").trim(),
      address: String(data.get("address") ?? "").trim(),
      capacity,
      status: "active",
      demarc: nextDemarc,
      latitude: Number.isFinite(latitude) ? latitude : demarc.latitude,
      longitude: Number.isFinite(longitude) ? longitude : demarc.longitude,
      group: "New coverage",
      ports: Array.from({ length: capacity }, (_, i) => ({ id: `${id}-${i}`, number: i + 1, status: "available", price: 0 })),
    };
    setItems((current) => [item, ...current]);
    setActive(id);
    setCity("All locations");
    setStatusFilter("All status");
    setFormError("");
    setShowAdd(false);
    setSection("ODP inventory");
  };

  const selectOnMap = (id: string) => {
    setActive(id);
    setSection("ODP inventory");
  };

  return (
    <main className="ir">
      <header className="ir-top">
        <div className="ir-brand">
          <span className="ir-mark"><i /><i /><i /><i /></span>
          <b>fibra</b>
          <span className="ir-divider" />
          <span className="ir-workspace">Sagara Network <ChevronDown size={13} /></span>
        </div>
        <div className="ir-topright">
          <span className="ir-live"><i /> PROVIDER WORKSPACE</span>
          <button aria-label="Notifications" className="ir-icon"><Bell size={17} /></button>
          <span className="ir-avatar">RA</span>
          <span className="ir-user">Rani Aditya<small>Network operator</small></span>
        </div>
      </header>

      <div className="ir-layout">
        <aside className="ir-sidebar">
          <div className="ir-sidebar-label">OPERATIONS</div>
          {nav.map(({ label, icon: Icon }) => (
            <button key={label} className={`ir-nav ${section === label ? "is-active" : ""}`} onClick={() => setSection(label)}>
              <Icon size={16} />
              <span>{label}</span>
              {label === "ODP inventory" && <span className="ir-nav-count">{items.length}</span>}
            </button>
          ))}
          <div className="ir-side-rule" />
          <div className="ir-sidebar-label">WORKSPACE</div>
          <button className={`ir-nav ${section === "Activity" ? "is-active" : ""}`} onClick={() => setSection("Activity")}><Activity size={16} /><span>Activity log</span></button>
          <button className={`ir-nav ${section === "Settings" ? "is-active" : ""}`} onClick={() => setSection("Settings")}><Settings2 size={16} /><span>Settings</span></button>
          <div className="ir-health">
            <div><span className="ir-health-dot" /> NETWORK HEALTH</div>
            <b>All systems operational</b>
            <div className="ir-health-bars">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ height: `${38 + (i * 17) % 60}%` }} />)}</div>
            <small>Last sync · 2 minutes ago</small>
          </div>
          <div className="ir-sidebar-bottom"><span className="ir-avatar mini">SA</span><span>Sagara Access<small>Provider workspace</small></span><MoreHorizontal size={16} /></div>
        </aside>

        <section className="ir-main">
          <div className="ir-breadcrumb"><span>Operations</span><b>/</b><strong>{section}</strong><span className="ir-sync"><i /> Synced just now</span></div>
          <div className="ir-heading">
            <div><div className="ir-kicker">NETWORK CATALOG <span>·</span> JAKARTA METRO</div><h1>{section === "ODP inventory" ? "Network inventory" : section}</h1><p>Every ODP, handoff and available port, exactly where it lives.</p></div>
            <button className="ir-primary" onClick={() => { setFormError(""); setShowAdd(true); }}><Plus size={16} /> Publish new ODP</button>
          </div>

          <div className="ir-kpis">
            <div><span className="ir-kpi-icon"><Network size={16} /></span><span><small>PUBLISHED ODPs</small><b>{items.length}</b></span><em>Across the service area</em></div>
            <div><span className="ir-kpi-icon mint"><Signal size={16} /></span><span><small>AVAILABLE PORTS</small><b>{availablePorts}</b></span><em className="good">of {allPorts} network ports</em></div>
            <div><span className="ir-kpi-icon sand"><CircleDollarSign size={16} /></span><span><small>MONTHLY VALUE</small><b>{money(occupiedValue)}</b></span><em>Active port rules</em></div>
            <div className="ir-kpi-note"><ArrowUpRight size={15} /><span><b>Coverage is visible</b><small>{filtered.length} ODPs on map · {visibleDemarcations.length} handoffs</small></span></div>
          </div>

          <div className="ir-map-toolbar">
            <div className="ir-map-toolbar-title"><span className="ir-label">GEOGRAPHIC INVENTORY</span><span className="ir-map-live"><i /> LIVE CATALOG</span></div>
            <div className="ir-view-switch" role="group" aria-label="Map layout">
              <button className={mapMode === "split" ? "active" : ""} onClick={() => setMapMode("split")}><Layers3 size={14} /> List + map</button>
              <button className={mapMode === "map" ? "active" : ""} onClick={() => setMapMode("map")}><Compass size={14} /> Map only</button>
            </div>
          </div>

          <div className={`ir-workarea ${mapMode === "map" ? "map-only" : ""}`}>
            {mapMode === "split" && (
              <section className="ir-list">
                <div className="ir-list-head"><div><span className="ir-label">FIELD CATALOG</span><h2>ODP locations <small>{filtered.length} / {items.length}</small></h2></div><button className="ir-small-icon" aria-label="More inventory options"><MoreHorizontal size={17} /></button></div>
                <label className="ir-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search point, area or group" /><kbd>⌘ K</kbd></label>
                <div className="ir-filters">
                  <label className="ir-select"><span>AREA</span><select aria-label="Filter by area" value={city} onChange={(event) => setCity(event.target.value)}>{cities.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={12} /></label>
                  <label className="ir-select"><span>STATUS</span><select aria-label="Filter by ODP status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>All status</option><option>Active</option><option>Maintenance</option><option>Offline</option></select><ChevronDown size={12} /></label>
                </div>
                <div className="ir-filter-row"><span>MAP VISIBILITY <b>{filtered.length} ODPs</b></span><button onClick={() => { setQuery(""); setCity("All locations"); setStatusFilter("All status"); }}>Reset filters <X size={11} /></button></div>
                <div className="ir-records">
                  {filtered.map((item) => {
                    const available = item.ports.filter((port) => port.status === "available").length;
                    return <button key={item.id} className={`ir-record ${active === item.id ? "selected" : ""}`} onClick={() => selectOnMap(item.id)}>
                      <span className={`ir-record-glyph ${item.status}`}><Network size={17} /></span>
                      <span className="ir-record-body"><strong>{item.name}</strong><small>{item.code} <i>·</i> {item.city}</small><span className="ir-record-progress"><i style={{ width: `${available / item.capacity * 100}%` }} /></span></span>
                      <span className="ir-record-count"><b>{available}</b><small>/{item.capacity}</small></span>
                      <span className={`ir-status ${item.status}`}><i />{item.status}</span>
                    </button>;
                  })}
                  {!filtered.length && <div className="ir-empty"><Search size={19} /><b>No locations found</b><span>Try another ODP name, city or group.</span><button onClick={() => { setQuery(""); setCity("All locations"); setStatusFilter("All status"); }}>Clear all filters</button></div>}
                </div>
                <button className="ir-add-inline" onClick={() => { setFormError(""); setShowAdd(true); }}><Plus size={14} /> Add a location</button>
              </section>
            )}

            <section className={`ir-map-panel ${mapMode === "map" ? "expanded" : ""}`}>
              <div className="ir-map-head">
                <div><span className="ir-label">JAKARTA METRO AREA</span><h2>Every handoff, on the map</h2></div>
                <div className="ir-map-actions">
                  <button className={`ir-map-toggle ${showDemarcations ? "on" : ""}`} onClick={() => setShowDemarcations((value) => !value)} aria-pressed={showDemarcations}><Layers3 size={13} /> Demarcations</button>
                  <button className="ir-map-tool" aria-label="Center on region" onClick={() => setZoom(1)}><LocateFixed size={15} /></button>
                  <button className="ir-map-tool" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(0.82, Number((value - 0.14).toFixed(2))))}><ZoomOut size={15} /></button>
                  <button className="ir-map-tool" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(1.5, Number((value + 0.14).toFixed(2))))}><ZoomIn size={15} /></button>
                </div>
              </div>

              <div className="ir-map-viewport">
                <div className="ir-map-world" style={{ transform: `scale(${zoom})` }}>
                  <svg className="ir-map-art" viewBox="0 0 1000 620" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`Map showing ${filtered.length} ODPs and ${visibleDemarcations.length} demarcation points`}>
                    <defs>
                      <pattern id="map-dots" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1" fill="#b6c8b9" opacity=".32" /></pattern>
                      <filter id="pin-shadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#173d39" floodOpacity=".16" /></filter>
                    </defs>
                    <rect width="1000" height="620" fill="#e9eddf" />
                    <rect width="1000" height="620" fill="url(#map-dots)" />
                    <path className="ir-waterway" d="M-20 413 C80 383 112 424 177 408 S284 392 341 421 S457 451 532 420 S656 385 733 412 S875 454 1022 408 L1022 464 C914 502 836 470 740 455 S607 434 532 466 S402 490 326 461 S215 448 170 457 S56 443 -20 475Z" />
                    <path className="ir-park-shape" d="M61 79 C106 56 170 69 174 111 C180 152 119 173 80 154 C43 136 28 98 61 79Z" />
                    <path className="ir-park-shape park-b" d="M504 91 C545 57 621 66 641 104 C665 151 615 178 568 162 C526 148 480 122 504 91Z" />
                    <path className="ir-park-shape park-c" d="M813 275 C860 242 917 254 928 294 C938 337 899 362 855 352 C815 344 781 304 813 275Z" />
                    <g className="ir-map-minor-roads">
                      <path d="M-5 60 C134 109 252 12 384 74 S630 138 761 65 S926 46 1009 78" />
                      <path d="M-7 141 C101 171 196 106 291 144 S467 190 582 146 S811 109 1016 145" />
                      <path d="M-8 210 C101 242 208 185 302 220 S478 271 597 222 S837 194 1011 225" />
                      <path d="M-10 291 C113 315 193 267 317 293 S489 343 611 304 S826 270 1017 310" />
                      <path d="M-10 527 C118 494 218 548 340 519 S542 504 656 534 S859 566 1014 532" />
                      <path d="M56 -8 C33 135 88 210 47 332 S47 513 91 634" />
                      <path d="M161 -11 C121 110 194 221 156 348 S147 511 195 631" />
                      <path d="M262 -10 C226 101 301 210 264 348 S269 506 304 633" />
                      <path d="M388 -9 C344 100 423 224 380 355 S386 513 421 630" />
                      <path d="M511 -8 C473 114 542 225 509 340 S522 517 555 629" />
                      <path d="M657 -10 C621 102 692 228 656 351 S670 510 702 631" />
                      <path d="M784 -13 C743 111 814 221 780 357 S795 509 831 632" />
                      <path d="M917 -9 C883 113 953 235 913 360 S929 517 963 629" />
                    </g>
                    <g className="ir-map-major-roads">
                      <path d="M-12 183 C183 203 225 115 401 147 S651 214 1009 167" />
                      <path d="M-9 354 C138 316 243 369 394 335 S683 292 1010 357" />
                      <path d="M-10 579 C157 528 259 594 408 558 S686 524 1012 590" />
                      <path d="M112 -9 C176 97 117 184 234 281 S296 423 347 625" />
                      <path d="M465 -12 C421 106 517 218 467 340 S493 500 535 631" />
                      <path d="M846 -10 C791 108 879 224 830 360 S867 515 885 630" />
                    </g>
                    <g className="ir-map-street-labels">
                      <text x="131" y="128">JL. KEMANG RAYA</text>
                      <text x="472" y="247">JL. JEND. SUDIRMAN</text>
                      <text x="769" y="501">JL. MARGONDA RAYA</text>
                      <text x="78" y="33">JAKARTA SELATAN</text>
                      <text x="599" y="69">KUNINGAN</text>
                      <text x="747" y="382">DEPOK</text>
                    </g>

                    <g className="ir-fiber-lines">
                      {filtered.map((item) => {
                        const source = demarcations.find((demarcation) => demarcation.name === item.demarc);
                        if (!source) return null;
                        const from = project(source.latitude, source.longitude);
                        const to = project(item.latitude, item.longitude);
                        return <path key={`line-${item.id}`} className={`fiber-line ${item.status}`} d={`M${from.x} ${from.y} Q${(from.x + to.x) / 2 + 14} ${(from.y + to.y) / 2 - 11} ${to.x} ${to.y}`} />;
                      })}
                    </g>

                    {showDemarcations && visibleDemarcations.map((demarcation) => {
                      const point = project(demarcation.latitude, demarcation.longitude);
                      return <g key={demarcation.name} className="ir-demarc-marker" transform={`translate(${point.x} ${point.y})`} aria-label={`Demarcation ${demarcation.name}`}>
                        <circle className="demarc-halo" r="17" />
                        <circle className="demarc-core" r="11" />
                        <path className="demarc-icon" d="M-3 0h6M0-3v6" />
                        <rect className="demarc-label-bg" x="14" y="-12" width={demarcation.name.length * 6.4 + 15} height="23" rx="5" />
                        <text className="demarc-label" x="22" y="3">{demarcation.name}</text>
                      </g>;
                    })}

                    {filtered.map((item) => {
                      const point = project(item.latitude, item.longitude);
                      const available = item.ports.filter((port) => port.status === "available").length;
                      const labelWidth = Math.max(92, item.name.length * 6.1 + 24);
                      return <g
                        key={item.id}
                        className={`ir-odp-marker ${item.status} ${active === item.id ? "selected" : ""}`}
                        transform={`translate(${point.x} ${point.y})`}
                        role="button"
                        tabIndex={0}
                        aria-label={`${item.name}, ${available} of ${item.capacity} ports available, ${item.status}`}
                        onClick={() => selectOnMap(item.id)}
                        onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") selectOnMap(item.id); }}
                      >
                        <circle className="odp-halo" r={active === item.id ? 23 : 19} />
                        <circle className="odp-marker-shadow" r="12" filter="url(#pin-shadow)" />
                        <circle className="odp-marker-core" r="11" />
                        <path className="odp-marker-glyph" d="M-4 2h8M-3-2h6M0-5v10" />
                        <circle className="odp-status-dot" cx="8" cy="-8" r="4" />
                        <rect className="odp-label-bg" x="17" y="-18" width={labelWidth} height="37" rx="6" />
                        <text className="odp-label-name" x="27" y="-2">{item.name}</text>
                        <text className="odp-label-sub" x="27" y="10">{available} open <tspan>·</tspan> {item.status}</text>
                      </g>;
                    })}
                  </svg>
                </div>

                <div className="ir-map-location"><span><MapPin size={13} /></span><div><b>Greater Jakarta</b><small>Jakarta Selatan · Pusat · Depok</small></div></div>
                <div className="ir-map-zoom-label">1:{Math.round(34000 / zoom).toLocaleString("en")}</div>
                <div className="ir-map-scale"><i /><span>1 km</span></div>
                <div className="ir-map-legend">
                  <span><i className="legend-active" /> Active ODP</span>
                  <span><i className="legend-maintenance" /> Maintenance</span>
                  <span><i className="legend-offline" /> Offline</span>
                  <span><i className="legend-demarc" /> Demarcation</span>
                  <span><i className="legend-fiber" /> Fiber route</span>
                </div>
                <button className="ir-map-expand" onClick={() => setMapMode(mapMode === "map" ? "split" : "map")}><Compass size={13} /> {mapMode === "map" ? "Show inventory" : "Expand map"}</button>
              </div>

              <div className="ir-map-footer">
                <span><b>{filtered.length}</b> ODPs visible <i>·</i> <b>{visibleDemarcations.length}</b> demarcations <i>·</i> <b>{filtered.reduce((sum, item) => sum + item.ports.filter((port) => port.status === "available").length, 0)}</b> open ports</span>
                <span className="ir-map-foot-source"><span className="ir-sync-dot" /> Inventory synced just now <button onClick={() => { setQuery(""); setCity("All locations"); setStatusFilter("All status"); setZoom(1); }}>Fit all <ArrowDownRight size={12} /></button></span>
              </div>
            </section>
          </div>

          {selected && (
            <section className="ir-detail">
              <div className="ir-detail-top">
                <div className="ir-location-icon"><Network size={19} /></div>
                <div className="ir-detail-name"><span className="ir-label">{selected.code}</span><h2>{selected.name}</h2><p><MapPin size={13} /> {selected.address} <span>·</span> {selected.city}</p></div>
                <span className={`ir-status ${selected.status}`}><i /> {selected.status}</span>
                <button className="ir-detail-menu" aria-label="More location actions"><MoreHorizontal size={18} /></button>
              </div>
              <div className="ir-detail-meta"><span><Layers3 size={13} /> {selected.demarc}</span><span><SlidersHorizontal size={13} /> {selected.group}</span><span><FileText size={13} /> Updated today, 09:42</span></div>
              <div className="ir-capacity-banner">
                <div><span className="ir-label">PORT CAPACITY</span><div className="ir-capacity-figure"><b>{open}</b><span>of {selected.capacity} ports available</span></div><div className="ir-capacity-track"><i style={{ width: `${selected.capacity ? open / selected.capacity * 100 : 0}%` }} /></div><small>{selected.capacity - open} in service <span>·</span> {selected.capacity ? Math.round(open / selected.capacity * 100) : 0}% capacity remaining</small></div>
                <div className="ir-donut" style={{ "--fill": `${selected.capacity ? open / selected.capacity * 100 : 0}%` } as CSSProperties}><div><b>{selected.capacity ? Math.round(open / selected.capacity * 100) : 0}%</b><small>OPEN</small></div></div>
              </div>
              <div className="ir-ports-heading"><div><span className="ir-label">PORT MAP</span><h3>Port availability <small>Select a port to update its state</small></h3></div><button className="ir-sort" onClick={() => setSaved((value) => !value)}>{saved ? <><Check size={13} /> Saved</> : <>Manage ports <ArrowDownRight size={13} /></>}</button></div>
              <div className="ir-port-grid">{selected.ports.map((port) => <button key={port.id} onClick={() => togglePort(port.id)} className={`ir-port ${port.status}`} aria-label={`Port ${port.number}, ${port.status}`}><span>{String(port.number).padStart(2, "0")}</span><i />{port.status === "occupied" && <small>IN USE</small>}</button>)}</div>
              <div className="ir-bottom-detail">
                <div className="ir-price-block"><span className="ir-label">EFFECTIVE MONTHLY PRICE</span><b>{money(selected.ports[0]?.price || 275000)}<small> / port · month</small></b><span className="ir-price-source"><span>GROUP RULE</span> {selected.group} <ArrowUpRight size={12} /></span></div>
                <div className="ir-price-side"><span><i className="dot-open" /> Available</span><span><i className="dot-used" /> In service</span><button onClick={() => setSaved((value) => !value)}>{saved ? <Check size={13} /> : <CircleDollarSign size={13} />}{saved ? "Rule saved" : "Review pricing"}</button></div>
              </div>
              <div className="ir-history"><span className="ir-history-icon"><Activity size={14} /></span><span><b>Last network update</b><small>Port 09 marked available by Rani Aditya</small></span><time>Today · 09:42</time><ArrowUpRight size={14} /></div>
            </section>
          )}

          <footer className="ir-footer"><span>FIBRA / PROVIDER INVENTORY</span><span>Geographic catalog · Greater Jakarta <span className="ir-coords">{selected?.latitude.toFixed(4)}° / {selected?.longitude.toFixed(4)}°</span></span></footer>
        </section>
      </div>

      {showAdd && <div className="ir-modal-wrap" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowAdd(false); }}>
        <form className="ir-modal" onSubmit={addOdp}>
          <header><div><span className="ir-label">NETWORK CATALOG</span><h2>Publish an ODP</h2></div><button type="button" aria-label="Close" onClick={() => setShowAdd(false)}><X size={17} /></button></header>
          <p>Add a fiber point to the live map. Its coordinates place the handoff in the right neighborhood.</p>
          <label>ODP name<input name="name" required placeholder="e.g. Kemang / 019" /></label>
          <label>ODP code<input name="code" required placeholder="ODP-KMG-019" /></label>
          <div className="ir-modal-row"><label>City<input name="city" required placeholder="Jakarta Selatan" /></label><label>Port capacity<input name="capacity" type="number" min="1" max="64" defaultValue="16" required /></label></div>
          <label>Street address<input name="address" placeholder="Street and building" /></label>
          <label>Demarcation<select name="demarc" defaultValue={demarcations[0]!.name}>{demarcations.map((item) => <option key={item.name}>{item.name}</option>)}</select></label>
          <div className="ir-modal-row"><label>Latitude<input name="latitude" type="number" step="any" min="-90" max="90" placeholder="-6.2550" required /></label><label>Longitude<input name="longitude" type="number" step="any" min="-180" max="180" placeholder="106.8140" required /></label></div>
          {formError && <p className="ir-form-error">{formError}</p>}
          <div className="ir-modal-actions"><button type="button" className="ir-secondary" onClick={() => setShowAdd(false)}>Cancel</button><button className="ir-primary" type="submit"><Check size={15} /> Publish to map</button></div>
        </form>
      </div>}
    </main>
  );
}

export default InventoryRail;
