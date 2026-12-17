import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import * as maplibregl from "maplibre-gl";
import { kml as parseKml } from "@tmcw/togeojson";
import { unzipSync, strFromU8 } from "fflate";
import { useQueryClient } from "@tanstack/react-query";
import {
  Activity, ArrowRight, Banknote, Check, CircleAlert, Clock3, Download, FileUp, LocateFixed, MapPin,
  Network, Plus, RefreshCw, ShieldCheck, Signal, Ticket, Upload, Wallet, UsersRound, X,
} from "lucide-react";
import {
  getGetProviderInventoryQueryKey, getGetBusinessProfileQueryKey, getSearchCoverageQueryKey,
  getListReservationsQueryKey, getListOrdersQueryKey, getListFieldWorkOrdersQueryKey,
  getListTicketsQueryKey, getGetWalletQueryKey, getGetProviderSettingsQueryKey,
  getListProviderSettlementsQueryKey, getListKybProfilesQueryKey, getListAdminSettlementsQueryKey,
  getGetWorkspaceReferralsQueryKey, getListAdminWalletTopupsQueryKey,
  getGetAdminReferralSettingsQueryKey, getGetAdminWalletReferralExportsQueryKey, getListAdminReferralsQueryKey,
  getGetPlatformPaymentSettingsQueryKey,
  getGetAdminDataQueryKey, getListAdminTransferEmailAlertsQueryKey,
  getListProviderFeeExportPresetsQueryKey,
  useGetAdminWalletReferralExports,
  useListInvoicePaymentNotificationAttempts,
  useRecordInvoicePaymentRefund,
  useGetProviderInventory, useCreateDemarcation, useCreateOdp,
  useCreateOdpGroup, useSetPriceRule, useUpdateOdp, useImportProviderInventory,
  useSearchCoverage, useCreateReservation, useListReservations, useListOrders,
  useDispatchOrder, useReviewOrderHandover, useProvisionOrder, useListFieldWorkOrders,
  useUploadFieldEvidence, useSubmitInstallationProof, useReportFieldException,
  useGetBusinessProfile, useUpdateBusinessProfile, useSubmitBusinessProfile,
  useGetWallet, useCreateWalletTopup, useGetWorkspaceReferrals,
  useListTickets, useCreateTicket, useGetProviderSettings,
  useUpdateProviderSettings, useListProviderSettlements, useListKybProfiles,
  useReviewKybProfile, useListAdminSettlements, useReleaseSettlement,
  useGetAdminData, useCreditIspWallet, useUpdateAdminResource, useDeleteAdminResource,
  useGetPlatformPaymentSettings, useUpdatePlatformPaymentSettings, useReviewInvoicePayment,
  useReviewProviderFeeDispute, useReviewProviderFeePayment, useRetryInvoicePaymentNotification, useGetProviderFeeExports,
  usePayProviderFeeWithWallet, useListAdminWalletTopups, useReviewWalletTopup,
  useGetAdminReferralSettings, useUpdateAdminReferralSettings, useListAdminReferrals,
  useListAdminTransferEmailAlerts,
  useListProviderFeeExportPresets, useCreateProviderFeeExportPreset,
  useUpdateProviderFeeExportPreset, useDeleteProviderFeeExportPreset,
} from "@workspace/api-client-react";
import {
  feePaymentReviewCsvHeaders, feeReceivableCsvHeaders, mapFeePaymentReviewRows,
  mapFeeReceivableRows, serializeCsv,
} from "./provider-fee-export-csv.mjs";
import {
  buildProviderSettlementPrintHtml, providerSettlementCsv, providerSettlementReconciles,
} from "./provider-settlement-export.mjs";
import {
  mapReferralRewardRows, mapWalletLedgerRows, mapWalletTopupRows, referralRewardCsvHeaders,
  walletLedgerCsvHeaders, walletTopupCsvHeaders,
} from "./wallet-referral-export-csv.mjs";
import "maplibre-gl/dist/maplibre-gl.css";
import "./operations.css";

type Row = Record<string, any>;
const asRows = (value: unknown): Row[] => Array.isArray(value) ? value as Row[] : [];
const fmtMoney = (v: unknown, c = "IDR") => typeof v !== "number" ? "—" : new Intl.NumberFormat("en", { style: "currency", currency: c, maximumFractionDigits: 0 }).format(v);
const stamp = (v: unknown) => v ? new Date(String(v)).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "—";
const errText = (e: unknown) => e instanceof Error ? e.message : "The request could not be completed.";
function downloadCsv(filename: string, headers: readonly string[], rows: readonly unknown[][]) {
  const contents = serializeCsv(headers, rows);
  const url = URL.createObjectURL(new Blob(["\uFEFF", contents], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadText(filename: string, contents: string, type: string) {
  const url = URL.createObjectURL(new Blob(["\uFEFF", contents], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function printProviderSettlement(settlement: Row) {
  const printWindow = window.open("", "_blank");
  if (!printWindow) return;
  printWindow.opener = null;
  printWindow.addEventListener("load", () => {
    printWindow.focus();
    printWindow.print();
  }, { once: true });
  printWindow.document.open();
  printWindow.document.write(buildProviderSettlementPrintHtml(settlement));
  printWindow.document.close();
}
const ratePercent = (basisPoints: unknown) => {
  const value = Number(basisPoints);
  return Number.isFinite(value) ? (value / 100).toFixed(2) : "";
};

function OpHeader({ kicker, title, desc, action }: { kicker: string; title: string; desc: string; action?: React.ReactNode }) {
  return <header className="op-head"><div><div className="op-kicker">{kicker}</div><h1>{title}</h1><p>{desc}</p></div>{action && <div className="op-head-action">{action}</div>}</header>;
}
function Notice({ children, bad = false }: { children: React.ReactNode; bad?: boolean }) {
  return <div role="status" className={`op-notice ${bad ? "is-bad" : ""}`}>{bad ? <CircleAlert size={16} /> : <Check size={16} />}{children}</div>;
}
function QueryState({ loading, error, retry }: { loading: boolean; error: boolean; retry: () => void }) {
  if (loading) return <div className="op-skeleton"><i /><i /><i /></div>;
  if (error) return <div className="op-empty"><CircleAlert /><b>Could not reach Fibra services</b><span>Your data is unchanged. Try again.</span><button className="op-button secondary" onClick={retry}><RefreshCw size={14} /> Retry</button></div>;
  return null;
}
function MapView({ points, links = [], approximate = false }: { points: { id: string; lat: number; lng: number; title: string; detail?: string; kind?: string }[]; links?: [number, number, number, number][]; approximate?: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  useEffect(() => {
    if (!el.current) return;
    const map = new maplibregl.Map({ container: el.current, style: "https://tiles.openfreemap.org/styles/liberty", center: [106.8456, -6.2088], zoom: 10, attributionControl: { compact: true } });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;
    return () => { markersRef.current.forEach(m => m.remove()); markersRef.current = []; map.remove(); mapRef.current = null; };
  }, []);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];
    points.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng)).forEach((p, i) => {
      const node = document.createElement("button");
      node.type = "button"; node.className = `map-pin ${p.kind === "demarcation" ? "is-core" : "is-odp"}`;
      node.setAttribute("aria-label", p.title); node.title = `${p.title}${p.detail ? ` · ${p.detail}` : ""}`;
      const marker = new maplibregl.Marker({ element: node }).setLngLat([p.lng, p.lat]).addTo(map);
      markersRef.current.push(marker);
      if (i === 0) node.dataset.first = "true";
    });
    if (points.length) {
      const valid = points.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
      if (valid.length === 1) map.flyTo({ center: [valid[0].lng, valid[0].lat], zoom: approximate ? 12 : 14, duration: 550 });
      else if (valid.length > 1) {
        const bounds = new maplibregl.LngLatBounds();
        valid.forEach(p => bounds.extend([p.lng, p.lat]));
        map.fitBounds(bounds, { padding: 54, maxZoom: 14, duration: 550 });
      }
    }
    if (map.isStyleLoaded()) {
      const geo = { type: "FeatureCollection" as const, features: links.map((l, i) => ({ type: "Feature" as const, properties: { id: i }, geometry: { type: "LineString" as const, coordinates: [[l[1], l[0]], [l[3], l[2]]] } })) };
      const add = () => {
        if (map.getSource("fiber-links")) map.removeSource("fiber-links");
        if (map.getLayer("fiber-lines")) map.removeLayer("fiber-lines");
        if (!links.length) return;
        map.addSource("fiber-links", { type: "geojson", data: geo });
        map.addLayer({ id: "fiber-lines", type: "line", source: "fiber-links", paint: { "line-color": "#cc8540", "line-width": 2, "line-opacity": .66, "line-dasharray": [2, 2] } });
      };
      add();
    } else map.once("load", () => {
      if (map.getSource("fiber-links")) map.removeSource("fiber-links");
      if (map.getLayer("fiber-lines")) map.removeLayer("fiber-lines");
      if (links.length) {
        const geo = { type: "FeatureCollection" as const, features: links.map((l, i) => ({ type: "Feature" as const, properties: { id: i }, geometry: { type: "LineString" as const, coordinates: [[l[1], l[0]], [l[3], l[2]]] } })) };
        map.addSource("fiber-links", { type: "geojson", data: geo });
        map.addLayer({ id: "fiber-lines", type: "line", source: "fiber-links", paint: { "line-color": "#cc8540", "line-width": 2, "line-opacity": .66, "line-dasharray": [2, 2] } });
      }
    });
  }, [points, links, approximate]);
  return <div className="op-map-wrap"><div ref={el} className="op-map" /><div className="map-legend"><span><i className="legend-core" /> Demarcation</span><span><i />{approximate ? "Approximate coverage" : "ODP"}</span>{approximate && <b>Locations are intentionally approximate</b>}</div></div>;
}

function CSVRows(text: string): Record<string, string>[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(x => x.trim());
  const split = (line: string) => { const out: string[] = []; let value = "", quote = false; for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"' && line[i + 1] === '"' && quote) { value += '"'; i++; } else if (c === '"') quote = !quote; else if (c === "," && !quote) { out.push(value.trim()); value = ""; } else value += c; } out.push(value.trim()); return out; };
  if (!lines.length) return [];
  const header = split(lines[0]).map(s => s.toLowerCase().replace(/[^a-z0-9]/g, ""));
  return lines.slice(1).map(line => Object.fromEntries(split(line).map((v, i) => [header[i] || `field${i}`, v])));
}
async function parseUpload(file: File): Promise<Record<string, unknown>[]> {
  const ext = file.name.toLowerCase().split(".").pop();
  if (ext === "csv") return CSVRows(await file.text());
  let content = await file.text();
  if (ext === "kmz") {
    const zip = unzipSync(new Uint8Array(await file.arrayBuffer()));
    const key = Object.keys(zip).find(x => x.toLowerCase().endsWith(".kml"));
    if (!key) throw new Error("This KMZ does not contain a KML document.");
    content = strFromU8(zip[key]);
  }
  if (ext === "kml" || ext === "kmz") {
    const doc = new DOMParser().parseFromString(content, "text/xml");
    const collection = parseKml(doc) as GeoJSON.FeatureCollection;
    return collection.features.filter(f => f.geometry?.type === "Point").map(f => {
      const coords = f.geometry?.type === "Point" ? f.geometry.coordinates : [];
      return { ...(f.properties || {}), longitude: coords[0], latitude: coords[1] };
    });
  }
  if (ext === "geojson" || ext === "json") {
    const value = JSON.parse(content);
    const features = value.type === "FeatureCollection" ? value.features : value.type === "Feature" ? [value] : [];
    return features.map((f: any) => ({ ...(f.properties || {}), ...(f.geometry?.type === "Point" ? { longitude: f.geometry.coordinates[0], latitude: f.geometry.coordinates[1] } : {}) }));
  }
  throw new Error("Choose a CSV, GeoJSON, KML or KMZ file.");
}

export function ProviderInventoryPage() {
  const inv = useGetProviderInventory();
  const qc = useQueryClient();
  const createDemarc = useCreateDemarcation(); const createOdp = useCreateOdp(); const createGroup = useCreateOdpGroup();
  const setRule = useSetPriceRule(); const updateOdp = useUpdateOdp(); const importer = useImportProviderInventory();
  const [tab, setTab] = useState("map"); const [modal, setModal] = useState(""); const [uploadName, setUploadName] = useState("");
  const [problem, setProblem] = useState(""); const [notice, setNotice] = useState("");
  const [capacityDraft, setCapacityDraft] = useState<Record<string, string>>({});
  const [priceScope,setPriceScope]=useState("group");
  const data = inv.data; const odps = data?.odps || []; const demarcs = data?.demarcations || []; const groups = data?.groups || [];
  const points = useMemo(() => [
    ...demarcs.filter(x => x.latitude != null && x.longitude != null).map(x => ({ id: x.id, lat: x.latitude!, lng: x.longitude!, title: x.name, detail: `${x.code} · ${x.city}`, kind: "demarcation" })),
    ...odps.filter(x => x.latitude != null && x.longitude != null).map(x => ({ id: x.id, lat: x.latitude!, lng: x.longitude!, title: x.name, detail: `${x.code} · ${x.availablePorts}/${x.capacity} open`, kind: "odp" })),
  ], [demarcs, odps]);
  const links = useMemo(() => odps.flatMap(o => { const d = demarcs.find(x => x.id === o.demarcationId); return d?.latitude != null && d.longitude != null && o.latitude != null && o.longitude != null ? [[d.latitude, d.longitude, o.latitude, o.longitude] as [number, number, number, number]] : []; }), [odps, demarcs]);
  const finish = () => { setModal(""); setProblem(""); setNotice("Inventory updated."); void qc.invalidateQueries({ queryKey: getGetProviderInventoryQueryKey() }); };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); const val = (k: string) => String(f.get(k) || "");
    if (modal === "demarc") createDemarc.mutate({ data: { name: val("name"), code: val("code"), city: val("city"), address: val("address"), latitude: Number(val("latitude")), longitude: Number(val("longitude")) } }, { onSuccess: finish, onError: e => setProblem(errText(e)) });
    if (modal === "odp") createOdp.mutate({ data: { name: val("name"), code: val("code"), city: val("city"), address: val("address"), demarcationId: val("demarcationId"), latitude: Number(val("latitude")), longitude: Number(val("longitude")), capacity: Number(val("capacity")) } }, { onSuccess: finish, onError: e => setProblem(errText(e)) });
    if (modal === "group") createGroup.mutate({ data: { name: val("name"), description: val("description"), demarcationIds: f.getAll("demarcationIds").map(String), odpIds: f.getAll("odpIds").map(String) } }, { onSuccess: finish, onError: e => setProblem(errText(e)) });
    if (modal === "price") setRule.mutate({ data: { scope: val("scope"), targetId: val("targetId"), monthlyPrice: Number(val("monthlyPrice")), currency: val("currency") || "IDR" } as never }, { onSuccess: finish, onError: e => setProblem(errText(e)) });
  };
  const upload = async (file?: File) => {
    if (!file) return;
    try { const records = await parseUpload(file); setUploadName(file.name); importer.mutate({ data: { format: file.name.split(".").pop()?.toLowerCase(), records } as never }, { onSuccess: finish, onError: e => setProblem(errText(e)) }); }
    catch (e) { setProblem(errText(e)); }
  };
  const busy = createDemarc.isPending || createOdp.isPending || createGroup.isPending || setRule.isPending || importer.isPending;
  const tabs = [["map", "Network map"], ["odps", `ODPs · ${odps.length}`], ["demarcations", `Demarcations · ${demarcs.length}`], ["groups", `Groups · ${groups.length}`], ["import", "Import"]];
  return <div className="operations-page">
     <OpHeader kicker="PROVIDER · NETWORK CATALOG" title="Inventory, on the map." desc="Exact asset coordinates stay inside your provider workspace. Edit capacity and publish clean network structure." action={<><button className="op-button secondary" onClick={() => {setPriceScope(groups.length?"group":odps.length?"odp":"port");setModal("price")}}>Set price rule</button><button className="op-button" onClick={() => setModal("odp")}><Plus size={15} /> Add ODP</button></>} />
    <div className="op-stats"><div><span>ODPs</span><b>{odps.length}</b></div><div><span>Published capacity</span><b>{odps.reduce((n, x) => n + x.capacity, 0)}</b></div><div><span>Ports available</span><b>{odps.reduce((n, x) => n + x.availablePorts, 0)}</b></div><div><span>Geocoded assets</span><b>{points.length}</b></div></div>
    <nav className="op-tabs">{tabs.map(([id, label]) => <button key={id} className={tab === id ? "selected" : ""} onClick={() => setTab(id)}>{label}</button>)}</nav>
    <QueryState loading={inv.isLoading} error={inv.isError} retry={() => void inv.refetch()} />
    {!inv.isLoading && !inv.isError && <>
      {notice && <Notice>{notice}</Notice>}{problem && <Notice bad>{problem}</Notice>}
      {tab === "map" && <div className="map-layout"><MapView points={points} links={links} /><aside className="map-rail"><div className="rail-title"><span>NETWORK ASSETS</span><b>{points.length}</b></div><div className="asset-list">{points.length ? points.map(p => <article key={p.id}><i className={p.kind === "demarcation" ? "asset-dot core" : "asset-dot"} /><div><b>{p.title}</b><small>{p.detail}</small></div></article>) : <div className="rail-empty">Add coordinates to show assets here.</div>}</div><div className="rail-actions"><button className="op-button secondary" onClick={() => setModal("demarc")}><Plus size={14} /> Demarcation</button><button className="op-button secondary" onClick={() => setModal("group")}><Plus size={14} /> Group</button></div></aside></div>}
      {tab === "odps" && <div className="op-table-wrap"><table className="op-table"><thead><tr><th>ODP / CODE</th><th>LOCATION</th><th>CAPACITY</th><th>STATUS</th><th>PRICE</th><th>COORDINATES</th></tr></thead><tbody>{odps.map(o => <tr key={o.id}><td><b>{o.name}</b><small>{o.code}</small></td><td>{o.city}<small>{o.address || "Address not set"}</small></td><td><div className="capacity-control"><b>{o.availablePorts}</b><span>/ {o.capacity} open</span></div><div className="op-progress"><i style={{ width: `${o.capacity ? o.availablePorts / o.capacity * 100 : 0}%` }} /></div><div className="capacity-edit"><input aria-label={`Capacity for ${o.name}`} type="number" min={Math.max(1, o.capacity - o.availablePorts)} max="512" value={capacityDraft[o.id] ?? String(o.capacity)} onChange={e=>setCapacityDraft(current=>({...current,[o.id]:e.target.value}))}/><button className="op-button secondary" disabled={updateOdp.isPending||Number(capacityDraft[o.id]??o.capacity)===o.capacity} onClick={()=>updateOdp.mutate({id:o.id,data:{capacity:Number(capacityDraft[o.id]??o.capacity)}},{onSuccess:()=>{setCapacityDraft(current=>({...current,[o.id]:String(Number(capacityDraft[o.id]??o.capacity))}));void qc.invalidateQueries({queryKey:getGetProviderInventoryQueryKey()})}})}>Save</button></div></td><td><select value={o.status} aria-label={`ODP ${o.name} status`} onChange={e => updateOdp.mutate({ id: o.id, data: { status: e.target.value as "active" | "offline" | "maintenance" } }, { onSuccess: () => void qc.invalidateQueries({ queryKey: getGetProviderInventoryQueryKey() }) })}><option value="active">Active</option><option value="maintenance">Maintenance</option><option value="offline">Offline</option></select></td><td>{o.ports.find(p => p.effectivePrice != null)?.effectivePrice != null ? fmtMoney(o.ports.find(p => p.effectivePrice != null)?.effectivePrice) : "No rule"}</td><td className="coords">{o.latitude ?? "—"}, {o.longitude ?? "—"}</td></tr>)}</tbody></table>{!odps.length && <div className="op-empty"><Network /><b>No ODPs published</b><span>Add the first ODP to map provider capacity.</span><button className="op-button" onClick={() => setModal("odp")}><Plus size={14} /> Add ODP</button></div>}</div>}
      {tab === "demarcations" && <div className="op-record-grid">{demarcs.map(x => <article key={x.id}><span className="op-icon"><MapPin size={16} /></span><small>{x.code}</small><h3>{x.name}</h3><p>{x.city}{x.address ? ` · ${x.address}` : ""}</p><footer>{odps.filter(o => o.demarcationId === x.id).length} linked ODPs · {x.latitude ?? "—"}, {x.longitude ?? "—"}</footer></article>)}{!demarcs.length && <div className="op-empty"><b>No demarcations yet</b><span>Set a network handoff location first.</span></div>}</div>}
      {tab === "groups" && <div className="op-record-grid">{groups.map(g => <article key={g.id}><span className="op-icon"><Network size={16} /></span><small>NETWORK GROUP</small><h3>{g.name}</h3><p>{g.description || "No description"} </p><footer>{g.odpIds.length} ODPs · {g.demarcationIds.length} demarcations · shared price {fmtMoney(g.monthlyPrice, g.currency || "IDR")}</footer></article>)}{!groups.length && <div className="op-empty"><b>No groups yet</b><span>Join ODPs and demarcations to create shared price scopes.</span></div>}</div>}
      {tab === "import" && <section className="import-panel"><div className="import-icon"><FileUp size={24} /></div><div><div className="op-kicker">BULK INVENTORY</div><h2>Bring a network file in.</h2><p>Parse CSV, GeoJSON, KML or KMZ and send the validated records through the provider inventory importer.</p><label className="op-button secondary file-pick"><Upload size={15} /> Select file<input type="file" accept=".csv,.geojson,.json,.kml,.kmz" onChange={e => void upload(e.target.files?.[0])} /></label><small>{uploadName || "No file selected"} · import is saved by the API</small>{importer.isPending && <span>Importing records…</span>}</div></section>}
    </>}
    {modal && <div className="op-modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setModal("")}><form className="op-modal" onSubmit={submit}><header><div><div className="op-kicker">PROVIDER INVENTORY</div><h2>{modal === "demarc" ? "Add demarcation" : modal === "odp" ? "Publish an ODP" : modal === "group" ? "Create ODP group" : "Set effective price"}</h2></div><button type="button" className="icon-close" onClick={() => setModal("")}><X size={17} /></button></header>
      {modal === "demarc" && <><label>Name<input name="name" required /></label><label>Code<input name="code" required /></label><label>City<input name="city" required /></label><label>Street address<input name="address" /></label><div className="form-pair"><label>Latitude<input name="latitude" type="number" step="any" required /></label><label>Longitude<input name="longitude" type="number" step="any" required /></label></div></>}
      {modal === "odp" && <><label>Name<input name="name" required /></label><label>ODP code<input name="code" required /></label><label>Demarcation<select name="demarcationId" required>{demarcs.map(x => <option key={x.id} value={x.id}>{x.name} · {x.city}</option>)}</select></label><label>City<input name="city" required /></label><label>Address<input name="address" /></label><div className="form-pair"><label>Latitude<input name="latitude" type="number" step="any" required /></label><label>Longitude<input name="longitude" type="number" step="any" required /></label></div><label>Port capacity<input name="capacity" type="number" min="1" max="512" defaultValue="8" required /></label></>}
      {modal === "group" && <><label>Group name<input name="name" required /></label><label>Description<input name="description" /></label><label>Demarcations<select name="demarcationIds" multiple>{demarcs.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>ODPs<select name="odpIds" multiple>{odps.map(x => <option key={x.id} value={x.id}>{x.name} · {x.code}</option>)}</select></label><small>Use Ctrl or Command to select multiple network points.</small></>}
      {modal === "price" && <><label>Scope<select name="scope" value={priceScope} onChange={e=>setPriceScope(e.target.value)}><option value="group" disabled={!groups.length}>Group</option><option value="odp" disabled={!odps.length}>ODP</option><option value="port" disabled={!odps.some(o=>o.ports.length)}>Port</option></select></label><label>Target<select name="targetId" required>{priceScope==="group"&&groups.map(x => <option key={`g-${x.id}`} value={x.id}>Group · {x.name}</option>)}{priceScope==="odp"&&odps.map(x => <option key={`o-${x.id}`} value={x.id}>ODP · {x.name}</option>)}{priceScope==="port"&&odps.flatMap(o => o.ports.map(p => <option key={p.id} value={p.id}>Port {p.portNumber} · {o.name}</option>))}</select></label><label>Monthly price<input name="monthlyPrice" type="number" min="0" step="1" required /></label><label>Currency<select name="currency"><option value="IDR">IDR</option></select></label><small>Effective precedence: port, then ODP, then group.</small></>}
      {problem && <Notice bad>{problem}</Notice>}<footer><button type="button" className="op-button secondary" onClick={() => setModal("")}>Cancel</button><button className="op-button" disabled={busy}>{busy ? "Saving…" : "Save inventory"} <ArrowRight size={14} /></button></footer>
    </form></div>}
  </div>;
}

export function MarketplacePage() {
  const [lat, setLat] = useState(""); const [lng, setLng] = useState(""); const [drop, setDrop] = useState("250");
  const [customerLabel, setCustomerLabel] = useState("");
  const [params, setParams] = useState<{latitude:number;longitude:number;maxDropMeters:number} | null>(null);
  const coverage = useSearchCoverage(params || { latitude: 0, longitude: 0 }, { query: { enabled: !!params, queryKey: getSearchCoverageQueryKey(params || { latitude: 0, longitude: 0 }) } });
  const reservations = useListReservations(); const orders = useListOrders(); const create = useCreateReservation(); const handover = useReviewOrderHandover(); const qc = useQueryClient();
  const results = asRows(coverage.data); const pointRows = results.flatMap((r,i) => Number.isFinite(Number(r.latitude)) && Number.isFinite(Number(r.longitude)) ? [{ id:String(r.id || i), lat:Number(r.latitude), lng:Number(r.longitude), title:String(r.label || r.providerName || "Available coverage"), detail:`${r.availablePorts ?? "—"} ports · ${fmtMoney(r.effectivePrice ?? r.monthlyPrice, r.currency || "IDR")}` }] : []);
  const search = (e: FormEvent) => { e.preventDefault(); const a=Number(lat), b=Number(lng); if (Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a)<=90&&Math.abs(b)<=180) setParams({latitude:a,longitude:b,maxDropMeters:Number(drop)||250}); };
  const reserve = (r: Row) => create.mutate({ data: { odpId: String(r.id), latitude: params?.latitude, longitude: params?.longitude, customerLabel: customerLabel.trim() || undefined } as never }, { onSuccess: () => { void qc.invalidateQueries({ queryKey: getListReservationsQueryKey() }); void qc.invalidateQueries({ queryKey: getListOrdersQueryKey() }); void qc.invalidateQueries({ queryKey: getSearchCoverageQueryKey(params || undefined) }); } });
  return <div className="operations-page"><OpHeader kicker="ISP · SERVICEABILITY SEARCH" title="Coverage, before commitment." desc="Search the masked coverage index. Exact infrastructure identity stays private until your reservation is confirmed." action={<span className="privacy-tag"><ShieldCheck size={14} /> Masked by design</span>} />
     <form className="coverage-search" onSubmit={search}><div className="coverage-title"><LocateFixed size={18}/><div><b>Search by service location</b><span>Use customer coordinates; provider locations remain approximate.</span></div></div><label>Latitude<input required type="number" step="any" min="-90" max="90" value={lat} onChange={e=>setLat(e.target.value)} placeholder="-6.2088"/></label><label>Longitude<input required type="number" step="any" min="-180" max="180" value={lng} onChange={e=>setLng(e.target.value)} placeholder="106.8456"/></label><label>Customer/site reference<input value={customerLabel} onChange={e=>setCustomerLabel(e.target.value)} placeholder="Optional address or job reference"/></label><label>Max drop distance<select value={drop} onChange={e=>setDrop(e.target.value)}><option value="150">150 m</option><option value="250">250 m</option><option value="500">500 m</option><option value="1000">1 km</option></select></label><button className="op-button"><Signal size={15}/> Check coverage</button></form>
    {coverage.isLoading && params && <div className="op-skeleton"><i/><i/></div>}
    {coverage.isError && <Notice bad>{errText(coverage.error)}</Notice>}
    {params && !coverage.isLoading && !coverage.isError && <><div className="coverage-results-head"><div><div className="op-kicker">COVERAGE RESULTS</div><h2>{results.length} potential handoffs</h2></div><span>Identity and coordinates are intentionally generalized.</span></div><div className="coverage-map-grid"><MapView points={pointRows} approximate/><div className="coverage-list">{results.length ? results.map((r,i)=><article key={String(r.id||i)}><div className="coverage-provider"><span className="op-icon"><Network size={16}/></span><div><b>{r.providerName || "Verified network partner"}</b><small>{r.areaLabel || r.city || "Nearby service area"}</small></div><span className="verified"><ShieldCheck size={13}/> Verified</span></div><div className="coverage-card-bottom"><div><small>Effective monthly</small><b>{fmtMoney(r.effectivePrice ?? r.monthlyPrice,r.currency||"IDR")}</b><span>{r.priceScope ? `Price by ${r.priceScope}` : "Provider rate card"}</span></div><div><small>Port capacity</small><b>{r.availablePorts ?? "—"} open</b><span>{r.distanceMeters ? `${r.distanceMeters} m approximate` : "Within search radius"}</span></div><button className="op-button" disabled={create.isPending || !r.id} onClick={()=>reserve(r)}><Clock3 size={14}/> Reserve · 48h</button></div></article>) : <div className="op-empty"><MapPin/><b>No serviceable handoff found</b><span>Try a broader drop distance or confirm the customer location.</span></div>}</div></div></>}
    <section className="reservation-section"><div className="op-section-heading"><div><div className="op-kicker">YOUR QUEUE</div><h2>Active reservations</h2></div><button className="op-button secondary" onClick={()=>void reservations.refetch()}><RefreshCw size={14}/> Refresh</button></div>{reservations.isLoading?<div className="op-skeleton"><i/></div>:reservations.isError?<Notice bad>{errText(reservations.error)}</Notice>:asRows(reservations.data).length?asRows(reservations.data).map((r,i)=><article className="reservation-row" key={r.id||i}><div><b>{r.providerName||r.coverageLabel||"Reserved provider capacity"}</b><small>{r.status||"reserved"} · expires {stamp(r.expiresAt)}</small></div><strong>{fmtMoney(r.monthlyPrice,r.currency||"IDR")}</strong><span className="status-chip">{r.status||"reserved"}</span></article>):<div className="op-empty compact"><Clock3/><b>No active reservations</b><span>Your 48-hour port holds appear here.</span></div>}</section>
     <section className="reservation-section"><div className="op-section-heading"><div><div className="op-kicker">SERVICE LIFECYCLE</div><h2>Orders and handover</h2></div><button className="op-button secondary" onClick={()=>void orders.refetch()}><RefreshCw size={14}/> Refresh</button></div>{orders.isLoading?<div className="op-skeleton"><i/></div>:orders.isError?<Notice bad>{errText(orders.error)}</Notice>:asRows(orders.data).length?asRows(orders.data).map((r,i)=><article className="reservation-row order-summary" key={r.id||i}><div><b>{r.circuitId||r.id}</b><small>{r.odpName||"FTTH service"} · port {r.portNumber??"—"} · {r.location?.address||"Exact site shared after provider dispatch"}</small></div><span className="status-chip">{r.state||"PORT_RESERVED"}</span>{r.state==="INSTALLED_PENDING_QC"&&<div className="handover-actions"><button className="op-button secondary" disabled={handover.isPending} onClick={()=>{const note=window.prompt("Optional installation review note")||"";handover.mutate({id:String(r.id),data:{accepted:false,note} as never},{onSuccess:()=>void qc.invalidateQueries({queryKey:getListOrdersQueryKey()}),onError:e=>window.alert(errText(e))})}}>Request rework</button><button className="op-button" disabled={handover.isPending} onClick={()=>handover.mutate({id:String(r.id),data:{accepted:true} as never},{onSuccess:()=>void qc.invalidateQueries({queryKey:getListOrdersQueryKey()}),onError:e=>window.alert(errText(e))})}>Accept installation</button></div>}</article>):<div className="op-empty compact"><Ticket/><b>No service orders yet</b><span>Port reservations turn into service orders here.</span></div>}</section>
    {create.isError && <Notice bad>{errText(create.error)}</Notice>}
  </div>;
}

export function VerificationPage() {
  const profile=useGetBusinessProfile(); const update=useUpdateBusinessProfile(); const submit=useSubmitBusinessProfile(); const qc=useQueryClient(); const data=(profile.data||{}) as Row;
  const [draft,setDraft]=useState<Row>({}); const [message,setMessage]=useState("");
  useEffect(()=>setDraft(data),[profile.data]);
  const fields=["legalName","registrationNumber","taxNumber","telecomLicense","asn"];
  const save=(e:FormEvent)=>{e.preventDefault();update.mutate({data:draft as never},{onSuccess:()=>{setMessage("Business profile saved.");void qc.invalidateQueries({queryKey:getGetBusinessProfileQueryKey()})},onError:e=>setMessage(errText(e))})};
  return <div className="operations-page"><OpHeader kicker="WORKSPACE · KYB" title="Business verification." desc="Keep legal and operating details current. Submission queues your profile for platform review." action={<span className={`status-chip ${data.status||data.kybStatus||"draft"}`}>{data.status||data.kybStatus||"draft"}</span>}/><QueryState loading={profile.isLoading} error={profile.isError} retry={()=>void profile.refetch()}/>
    {!profile.isLoading&&!profile.isError&&<div className="verification-layout"><aside className="verification-note"><span className="op-icon"><ShieldCheck size={19}/></span><h2>Verification record</h2><p>Fibra platform staff review your submitted business credentials. Your workspace authorization remains unchanged while review is pending.</p><dl><div><dt>Review status</dt><dd>{data.status||data.kybStatus||"Not submitted"}</dd></div><div><dt>Last submitted</dt><dd>{stamp(data.submittedAt)}</dd></div><div><dt>Reviewer note</dt><dd>{data.reviewNote||"No review note"}</dd></div></dl></aside><form className="verification-form" onSubmit={save}><div className="op-kicker">BUSINESS DETAILS</div><h2>Company information</h2><div className="op-form-grid">{fields.map(key=><label key={key}>{key.replace(/([A-Z])/g," $1").replace(/^./,s=>s.toUpperCase())}<input value={draft[key]??""} onChange={e=>setDraft((d:Row)=>({...d,[key]:e.target.value}))}/></label>)}</div>{message&&<Notice bad={message.includes("could not")||message.includes("failed")}>{message}</Notice>}<footer><button className="op-button secondary" disabled={update.isPending}>{update.isPending?"Saving…":"Save profile"}</button><button type="button" className="op-button" disabled={submit.isPending} onClick={()=>submit.mutate(undefined as never,{onSuccess:()=>{setMessage("Profile submitted for review.");void qc.invalidateQueries({queryKey:getGetBusinessProfileQueryKey()})},onError:e=>setMessage(errText(e))})}>{submit.isPending?"Submitting…":"Submit for review"} <ArrowRight size={14}/></button></footer></form></div>}</div>;
}

export function ProviderOperationsPage() {
  const orders=useListOrders(); const settings=useGetProviderSettings(); const settlements=useListProviderSettlements();
  const dispatch=useDispatchOrder();const provision=useProvisionOrder();const update=useUpdateProviderSettings(); const qc=useQueryClient();
  const [tech,setTech]=useState("");const [active,setActive]=useState("orders");const [notice,setNotice]=useState("");
  const rows=asRows(orders.data); const reload=()=>{void qc.invalidateQueries({queryKey:getListOrdersQueryKey()});void qc.invalidateQueries({queryKey:getListProviderSettlementsQueryKey()});};
  return <div className="operations-page"><OpHeader kicker="PROVIDER · SERVICE OPERATIONS" title="Dispatch to activation." desc="Review port requests, assign field work and record manual NOC actions. Nothing here connects to an OLT or moves money." action={<span className="privacy-tag"><Activity size={14}/> Operator console</span>}/>
    <nav className="op-tabs">{[["orders","Order queue"],["settings","Operating limits"],["settlements","Settlements"]].map(([id,label])=><button key={id} onClick={()=>setActive(id)} className={active===id?"selected":""}>{label}</button>)}</nav>
    {notice&&<Notice>{notice}</Notice>}
    {active==="orders"&&<><QueryState loading={orders.isLoading} error={orders.isError} retry={()=>void orders.refetch()}/>{!orders.isLoading&&!orders.isError&&(rows.length?rows.map((r,i)=><article className="order-row" key={r.id||i}><div className="order-status"><span className="op-icon"><Network size={16}/></span><div><b>{r.circuitId||"Service order"}</b><small>{r.odpName||"FTTH access"} · port {r.portNumber??"—"} · {stamp(r.createdAt)}</small></div></div><div><small>State</small><strong className="status-chip">{r.state||"PORT_RESERVED"}</strong></div><div className="order-location"><small>Service location</small><strong>{r.location?.address||"Hidden until technician dispatch"}</strong></div>{r.state==="PORT_RESERVED"&&<div className="order-controls"><input value={tech} onChange={e=>setTech(e.target.value)} placeholder="Technician's workspace user ID" aria-label="Technician workspace user ID"/><button className="op-button secondary" disabled={dispatch.isPending||!tech.trim()} onClick={()=>dispatch.mutate({id:String(r.id),data:{technicianUserId:tech.trim()} as never},{onSuccess:()=>{setTech("");setNotice("Field work assigned; service location is now available to the technician.");reload()},onError:e=>setNotice(errText(e))})}>Dispatch work</button></div>}{r.state==="PROVISIONING_VLAN"&&<div className="order-controls"><button className="op-button secondary" disabled={provision.isPending} onClick={()=>provision.mutate({id:String(r.id),data:{confirmed:false} as never},{onSuccess:()=>{setNotice("Manual NOC task queued.");reload()},onError:e=>setNotice(errText(e))})}>Queue NOC task</button><button className="op-button" disabled={provision.isPending} onClick={()=>{const note=window.prompt("Confirm the completed OLT change and record the NOC reference.");if(!note?.trim())return;provision.mutate({id:String(r.id),data:{confirmed:true,note:note.trim()} as never},{onSuccess:()=>{setNotice("Manual NOC confirmation recorded; service activated.");reload()},onError:e=>setNotice(errText(e))})}}>Confirm NOC complete</button></div>}{Array.isArray(r.events)&&r.events.length>0&&<details className="order-events"><summary>Order events · {r.events.length}</summary>{r.events.map((event:Row,j:number)=><p key={event.id||j}><time>{stamp(event.createdAt)}</time><b>{event.toState||"Event"}</b>{event.note||""}</p>)}</details>}</article>):<div className="op-empty"><Ticket/><b>Order queue is clear</b><span>Provider reservations and orders appear when an ISP commits a port.</span></div>)}</>}
    {active==="settings"&&<SettingsCard data={settings.data as Row} loading={settings.isLoading} onSave={v=>update.mutate({data:v as never},{onSuccess:()=>{setNotice("Operating limits saved.");void qc.invalidateQueries({queryKey:getGetProviderSettingsQueryKey()})},onError:e=>setNotice(errText(e))})} pending={update.isPending}/>}
    {active==="settlements"&&<SettlementList query={settlements} />}
  </div>;
}
function SettingsCard({data,loading,onSave,pending}:{data:Row;loading:boolean;onSave:(v:Row)=>void;pending:boolean}){
  const [draft,setDraft]=useState<Row>({});useEffect(()=>setDraft(data||{}),[data]);
  if(loading)return <div className="op-skeleton"><i/><i/></div>;
  return <form className="settings-card" onSubmit={e=>{e.preventDefault();onSave({
    maxDropMeters:Number(draft.maxDropMeters??250),reservationTtlHours:Number(draft.reservationTtlHours??48),
    capacityBuffer:Number(draft.capacityBuffer??0),platformCommissionBps:Number(draft.platformCommissionBps??0),
    provisioningMode:"MANUAL_NOC",oltVendor:draft.oltVendor??null,
    paymentMode:draft.paymentMode??"fibra_managed",bankName:draft.bankName||null,
    bankAccountName:draft.bankAccountName||null,bankAccountNumber:draft.bankAccountNumber||null,
  })}}>
    <div className="op-kicker">PROVIDER POLICY</div><h2>Reservation and provisioning limits</h2><p>These values apply to new service requests. NOC confirmation is an operator record, not a live OLT signal.</p>
    <div className="op-form-grid"><label>Reservation expiry (hours)<input type="number" min="1" max="168" value={draft.reservationTtlHours??48} onChange={e=>setDraft((d:Row)=>({...d,reservationTtlHours:Number(e.target.value)}))}/></label><label>Maximum drop (meters)<input type="number" min="1" max="5000" value={draft.maxDropMeters??250} onChange={e=>setDraft((d:Row)=>({...d,maxDropMeters:Number(e.target.value)}))}/></label><label>Capacity buffer (ports)<input type="number" min="0" max="32" value={draft.capacityBuffer??0} onChange={e=>setDraft((d:Row)=>({...d,capacityBuffer:Number(e.target.value)}))}/></label><label>Platform commission (basis points)<input type="number" min="0" max="5000" value={draft.platformCommissionBps??0} onChange={e=>setDraft((d:Row)=>({...d,platformCommissionBps:Number(e.target.value)}))}/></label><label>Provisioning mode<select value="MANUAL_NOC" disabled><option value="MANUAL_NOC">Manual NOC</option></select></label></div>
    <div className="op-kicker payment-settings-kicker">BANK TRANSFER ROUTING</div><h2>Where should invoices be paid?</h2><p>For direct-to-provider transfers, the provider reviews its own bank references. Once confirmed, any configured Fibra commission becomes a separate fee receivable; Fibra does not move money automatically.</p>
    <div className="op-form-grid"><label>Payment route<select value={String(draft.paymentMode??"fibra_managed")} onChange={e=>setDraft((d:Row)=>({...d,paymentMode:e.target.value}))}><option value="fibra_managed">ISP pays Fibra</option><option value="direct_to_provider">ISP pays provider directly</option></select></label><label>Bank name<input maxLength={120} value={draft.bankName??""} onChange={e=>setDraft((d:Row)=>({...d,bankName:e.target.value}))}/></label><label>Account holder<input maxLength={120} value={draft.bankAccountName??""} onChange={e=>setDraft((d:Row)=>({...d,bankAccountName:e.target.value}))}/></label><label>Account number<input maxLength={80} value={draft.bankAccountNumber??""} onChange={e=>setDraft((d:Row)=>({...d,bankAccountNumber:e.target.value}))}/></label></div>
    <button className="op-button" disabled={pending}>{pending?"Saving…":"Save provider settings"}</button>
  </form>;
}
function SettlementList({query}:{query:{data?:unknown;isLoading:boolean;isError:boolean;refetch:()=>unknown}}){
  const rows=asRows(query.data);return <><QueryState loading={query.isLoading} error={query.isError} retry={()=>void query.refetch()}/>{!query.isLoading&&!query.isError&&(rows.length?rows.map((r,i)=>{
    const invoices=asRows(r.invoices);const currency=String(r.currency||"IDR");
    const invoiceTotal=Math.round(invoices.reduce((total,invoice)=>total+Number(invoice.amount||0),0)*100)/100;
    const grossAmount=Number(r.grossAmount||0);const totalMatches=invoiceTotal===Math.round(grossAmount*100)/100;
    const canExport=providerSettlementReconciles(r);
    const filename=`provider-settlement-${String(r.periodStart||"period")}-${String(r.id||i).replace(/[^a-zA-Z0-9_-]/g,"")}`;
    return <details className="settlement-card" key={r.id||i}>
      <summary className="reservation-row settlement-summary">
        <div><b>{r.periodStart||"Settlement"} – {r.periodEnd||""}</b><small>{r.status||"pending"} · {stamp(r.createdAt)}{r.bankReference?` · Bank ref ${r.bankReference}`:""}</small></div>
        <div className="settlement-net"><small>Provider net</small><strong>{fmtMoney(r.netAmount??r.amount,currency)}</strong></div>
        <span className="status-chip">{r.status||"pending"}</span>
        <span className="settlement-toggle">Invoice breakdown</span>
      </summary>
      <div className="settlement-breakdown">
        <div className="settlement-totals">
          <div><small>Adjusted paid total</small><b>{fmtMoney(grossAmount,currency)}</b></div>
          <div><small>Platform fee</small><b>−{fmtMoney(Number(r.platformFee||0),currency)}</b></div>
          <div><small>SLA penalty</small><b>−{fmtMoney(Number(r.slaPenalty||0),currency)}</b></div>
          <div><small>Provider net</small><b>{fmtMoney(Number(r.netAmount??r.amount??0),currency)}</b></div>
        </div>
        <div className="settlement-invoices-heading"><b>Paid invoices</b><span>{invoices.length} {invoices.length===1?"invoice":"invoices"}</span></div>
        <div className="settlement-export-actions">
          <button type="button" className="op-button secondary" disabled={!canExport} title={canExport?"Download this settlement as CSV":"Exports require invoice amounts and currency to reconcile with settlement gross"} onClick={()=>downloadText(`${filename}.csv`,providerSettlementCsv(r),"text/csv;charset=utf-8")}><Download size={14}/> Download CSV</button>
          <button type="button" className="op-button secondary" disabled={!canExport} title={canExport?"Open a printable report for this settlement":"Reports require invoice amounts and currency to reconcile with settlement gross"} onClick={()=>printProviderSettlement(r)}>Print report</button>
        </div>
        {!canExport&&<p className="settlement-invoice-total is-mismatch">Exports are disabled because paid invoice amounts or currency do not reconcile with this settlement.</p>}
        {invoices.length?invoices.map((invoice,j)=><div className="settlement-invoice-row" key={invoice.id||j}>
          <div><b>{invoice.invoiceNumber||"Invoice"}</b><small>{invoice.serviceLabel||"FTTH service"} · {invoice.ispName||"ISP workspace"}</small></div>
          <div><small>Billing period</small><b>{invoice.billingStart} – {invoice.billingEnd}</b></div>
          <div className="settlement-invoice-amount"><strong>{fmtMoney(Number(invoice.amount||0),String(invoice.currency||currency))}</strong>{Number(invoice.refundAmount||0)>0&&<small>Original {fmtMoney(Number(invoice.originalAmount||0),String(invoice.currency||currency))} · refunds −{fmtMoney(Number(invoice.refundAmount),String(invoice.currency||currency))}</small>}</div>
        </div>):<div className="settlement-no-invoices">No paid Fibra-managed invoices were found for this settlement period.</div>}
        {invoices.length>0&&<p className={`settlement-invoice-total ${totalMatches?"":"is-mismatch"}`}>Invoice breakdown: {fmtMoney(invoiceTotal,currency)}{totalMatches?" · matches gross total":` · differs from gross total ${fmtMoney(grossAmount,currency)}`}</p>}
      </div>
    </details>;
  }):<div className="op-empty"><Wallet/><b>No settlements to inspect</b><span>Provider settlement statements will appear here.</span></div>)}</>;
}

export function FieldPage(){
  const work=useListFieldWorkOrders();const evidence=useUploadFieldEvidence();const proof=useSubmitInstallationProof();const exception=useReportFieldException();const qc=useQueryClient();
  const [readings,setReadings]=useState<Record<string,string>>({});const [serials,setSerials]=useState<Record<string,string>>({});const [exceptionNotes,setExceptionNotes]=useState<Record<string,string>>({});const [types,setTypes]=useState<Record<string,string>>({});const [message,setMessage]=useState("");
  const rows=asRows(work.data);const refresh=()=>void qc.invalidateQueries({queryKey:getListFieldWorkOrdersQueryKey()});
  const captureGps=()=>new Promise<GeolocationPosition>((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:15000,maximumAge:0}));
  const uploadProof=async(id:string,type:string,file:File)=>{
    try{
      if(type==="opm_reading"&&!readings[id])throw new Error("Enter the optical power reading before uploading its photo.");
      if(type==="ont_installed"&&!serials[id]?.trim())throw new Error("Enter the ONT serial before uploading the installation photo.");
      const gps=await captureGps();
      const bitmap=await createImageBitmap(file);const canvas=document.createElement("canvas");canvas.width=bitmap.width;canvas.height=bitmap.height;
      const context=canvas.getContext("2d");if(!context)throw new Error("This browser cannot prepare the evidence image.");
      context.drawImage(bitmap,0,0);bitmap.close();
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("Image conversion failed.")),"image/jpeg",.88));
      evidence.mutate({id,data:blob},{onSuccess:(uploaded)=>{
        const storageKey=(uploaded as Row)?.storageKey;
        if(!storageKey){setMessage("Image uploaded, but the server did not return its evidence reference.");return;}
        const photoType=type==="ont_installed"?"ont":type;
        proof.mutate({id,data:{photoType,storageKey,capturedAt:new Date().toISOString(),latitude:gps.coords.latitude,longitude:gps.coords.longitude,opmDbmValue:type==="opm_reading"?Number(readings[id]):undefined,ontSerial:type==="ont_installed"?serials[id].trim():undefined} as never},{onSuccess:(result)=>{
          const ready=(result as Row)?.installationReady;
          setTypes(current=>({...current,[`${id}-${type}`]:"Saved"}));
          setMessage(ready?"Evidence complete. Installation is waiting for ISP review.":"Photo and capture location saved.");
          refresh();
        },onError:error=>setMessage(errText(error))});
      },onError:error=>setMessage(errText(error))});
    }catch(error){setMessage(error instanceof GeolocationPositionError?"Allow precise location access to attach field evidence.":errText(error));}
  };
  return <div className="operations-page field-page"><OpHeader kicker="FIELD · ASSIGNED WORK" title="Work, from the pole." desc="Capture four installation photos, the meter reading, and a GPS check at the service site." action={<span className="privacy-tag"><MapPin size={14}/> Field view</span>}/><QueryState loading={work.isLoading} error={work.isError} retry={()=>void work.refetch()}/>{message&&<Notice bad={message.includes("failed")||message.includes("could not")||message.includes("Allow precise")}>{message}</Notice>}{!work.isLoading&&!work.isError&&(rows.length?rows.map((w,i)=>{const id=String(w.id||i);const saved=asRows(w.proofs);const paused=Boolean(w.slaPausedAt);const labels=["ODP patch and port","Optical meter display","Drop cable finish","Installed ONT"];return <article className="field-card" key={id}><header><div><div className="op-kicker">WORK ORDER · {w.circuitId||"FTTH"}</div><h2>{w.odpName||"Installation"}</h2><p>{w.customerAddress||w.serviceLocation?.label||"Service address unavailable"} · port {w.portNumber??"—"}</p></div><span className="status-chip">{w.state||w.status||"assigned"}</span></header><div className="field-meta"><span><MapPin size={14}/>{w.serviceLocation?.latitude!=null&&w.serviceLocation?.longitude!=null?`${w.serviceLocation.latitude}, ${w.serviceLocation.longitude}`:"No service coordinates supplied"}</span><span><Clock3 size={14}/> SLA {paused?"paused":"running"}</span><span>Due {stamp(w.slaDeadlineAt)}</span></div>{w.serviceLocation?.latitude!=null&&w.serviceLocation?.longitude!=null&&<a className="op-text-link" href={`https://www.google.com/maps?q=${w.serviceLocation.latitude},${w.serviceLocation.longitude}`} target="_blank" rel="noreferrer">Open assigned service location <ArrowRight size={13}/></a>}{w.state==="INSTALLED_PENDING_QC"||w.status==="completed"?<Notice>Evidence complete. Waiting for ISP handover review.</Notice>:<><label className="field-serial">ONT serial number<input value={serials[id]||""} onChange={e=>setSerials(current=>({...current,[id]:e.target.value}))} placeholder="Record the installed ONT serial"/></label><div className="field-submit"><label>Optical power meter reading (dBm)<input type="number" min="-60" max="0" step="0.1" value={readings[id]||""} onChange={e=>setReadings(current=>({...current,[id]:e.target.value}))} placeholder="-21.4"/></label><p>Capture a clear meter photo after entering the reading. Every photo needs a GPS fix within 250 m of the service site.</p></div><div className="proof-grid">{["odp_patch","opm_reading","drop_cable","ont_installed"].map((type,n)=>{const apiType=type==="ont_installed"?"ont":type;const done=saved.some(item=>item.photoType===apiType);return <label className="proof-slot" key={type}><span className="proof-number">0{n+1}</span><b>{labels[n]}</b><small>{done?"Evidence saved":"Required proof"}</small>{!done&&<><input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" aria-label={`Upload ${type} evidence`} disabled={evidence.isPending||proof.isPending} onChange={e=>{const file=e.target.files?.[0];if(file)void uploadProof(id,type,file);e.currentTarget.value=""}}/><span className="proof-upload"><Upload size={14}/>{types[`${id}-${type}`]||"Take or choose photo"}</span></>}</label>})}</div></>}{paused?<button className="op-button secondary" disabled={exception.isPending} onClick={()=>exception.mutate({id,data:{action:"resume"} as never},{onSuccess:()=>{setMessage("SLA resumed.");refresh()},onError:e=>setMessage(errText(e))})}>Resume SLA timer</button>:<div className="exception-control"><label>Site exception<select value="" onChange={e=>{const code=e.target.value;if(!code)return;const note=exceptionNotes[id]?.trim();if(!note){setMessage("Add a short site note before pausing the SLA.");return;}exception.mutate({id,data:{action:"pause",code,note} as never},{onSuccess:()=>{setMessage("Exception recorded and SLA paused.");refresh()},onError:error=>setMessage(errText(error))})}}><option value="">Pause SLA with reason…</option><option value="customer_absent">Customer absent</option><option value="access_blocked">Access blocked</option><option value="safety_risk">Safety risk</option><option value="weather">Weather</option><option value="other">Other site issue</option></select></label><input value={exceptionNotes[id]||""} onChange={e=>setExceptionNotes(current=>({...current,[id]:e.target.value}))} placeholder="Short site exception note"/></div>}</article>}) : <div className="op-empty"><Signal/><b>No assigned field work</b><span>Dispatched installations will be listed here.</span></div>)}</div>;
}

export function TicketsPage(){
  const tickets=useListTickets();const orders=useListOrders();const create=useCreateTicket();const [open,setOpen]=useState(false);const [message,setMessage]=useState("");const qc=useQueryClient();const rows=asRows(tickets.data);const orderRows=asRows(orders.data);
  const submit=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const f=new FormData(e.currentTarget);create.mutate({data:{orderId:String(f.get("orderId")),title:String(f.get("title")),description:String(f.get("description")),severity:String(f.get("severity"))} as never},{onSuccess:()=>{setOpen(false);setMessage("Ticket opened.");void qc.invalidateQueries({queryKey:getListTicketsQueryKey()})},onError:e=>setMessage(errText(e))})};
  return <div className="operations-page"><OpHeader kicker="SUPPORT · CIRCUIT DESK" title="Tickets with a clock." desc="Track circuit-impacting issues, severity and the response deadline." action={<button className="op-button" onClick={()=>setOpen(true)}><Plus size={15}/> Open ticket</button>}/><QueryState loading={tickets.isLoading} error={tickets.isError} retry={()=>void tickets.refetch()}/>{message&&<Notice bad={create.isError}>{message}</Notice>}{!tickets.isLoading&&!tickets.isError&&(rows.length?rows.map((t,i)=><article className="ticket-row" key={t.id||i}><div className="ticket-priority">{t.severity||"P3"}</div><div className="ticket-info"><b>{t.title||t.circuitId||"Circuit support"}</b><small>{t.circuitId||"Circuit not specified"} · Opened {stamp(t.createdAt)}</small></div><div><small>Deadline</small><b>{stamp(t.slaDeadlineAt)}</b></div><span className="status-chip">{t.status||"open"}</span><p>{t.description||"No further description."}</p></article>):<div className="op-empty"><Ticket/><b>No open circuit tickets</b><span>New support requests and SLA deadlines show here.</span><button className="op-button" onClick={()=>setOpen(true)}><Plus size={14}/> Open ticket</button></div>)}{open&&<div className="op-modal-backdrop"><form className="op-modal" onSubmit={submit}><header><div><div className="op-kicker">SUPPORT DESK</div><h2>Open circuit ticket</h2></div><button type="button" className="icon-close" onClick={()=>setOpen(false)}><X size={17}/></button></header><label>Service order<select name="orderId" required defaultValue=""><option value="" disabled>Select a circuit…</option>{orderRows.map(order=><option key={order.id} value={order.id}>{order.circuitId||order.id} · {order.state||"service"}</option>)}</select></label><label>Issue summary<input name="title" required/></label><label>Severity<select name="severity"><option value="P3">P3 · Standard</option><option value="P2">P2 · Degraded</option><option value="P1">P1 · Outage</option></select></label><label>What is happening?<textarea name="description" rows={4} required/></label>{create.isError&&<Notice bad>{errText(create.error)}</Notice>}<footer><button type="button" className="op-button secondary" onClick={()=>setOpen(false)}>Cancel</button><button className="op-button" disabled={create.isPending||orders.isLoading||!orderRows.length}>{create.isPending?"Opening…":"Create ticket"}</button></footer></form></div>}</div>;
}

export function WalletPage(){
  const wallet=useGetWallet();
  const referralsQuery=useGetWorkspaceReferrals();
  const topup=useCreateWalletTopup();
  const data=(wallet.data||{}) as Row;
  const referrals=(referralsQuery.data||{}) as Row;
  const ledger=asRows(data.entries);
  const topUps=asRows(data.topUps);
  const referralRows=asRows(referrals.referrals);
  const qc=useQueryClient();
  const [amount,setAmount]=useState("");
  const [bankReference,setBankReference]=useState("");
  const [notice,setNotice]=useState("");
  const [copyNotice,setCopyNotice]=useState("");
  const instructions=data.paymentInstructions as Row|undefined;
  const submitTopup=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    topup.mutate({data:{amount:Number(amount),bankReference:bankReference.trim()} as never},{
      onSuccess:()=>{setAmount("");setBankReference("");setNotice("Bank transfer submitted for Fibra review.");void qc.invalidateQueries({queryKey:getGetWalletQueryKey()})},
      onError:error=>setNotice(errText(error)),
    });
  };
  const shareLink=referrals.code
    ? `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/,"")}/sign-up?ref=${encodeURIComponent(String(referrals.code))}`
    : "";
  const copyLink=async()=>{
    try{await navigator.clipboard.writeText(shareLink);setCopyNotice("Referral link copied.")}
    catch{setCopyNotice("Copy failed. Select and copy the referral link manually.")}
  };
  return <div className="operations-page wallet-page">
    <OpHeader kicker="WORKSPACE · FINANCE" title="Wallet and referrals." desc="Top up by bank transfer, track ledger activity and invite another network workspace." action={<span className="privacy-tag"><Wallet size={14}/> Ledger-backed</span>}/>
    <QueryState loading={wallet.isLoading} error={wallet.isError} retry={()=>void wallet.refetch()}/>
    {!wallet.isLoading&&!wallet.isError&&<>
      <div className="wallet-balances">
        <article><small>Available balance</small><b>{fmtMoney(data.availableBalance??data.available,data.currency||"IDR")}</b><span>Can be used for Fibra wallet-backed charges</span></article>
        <article><small>Held balance</small><b>{fmtMoney(data.heldBalance??data.held,data.currency||"IDR")}</b><span>Reserved against active service orders</span></article>
      </div>
      {notice&&<Notice bad={topup.isError}>{notice}</Notice>}
      <div className="wallet-action-grid">
      <section className="settings-card wallet-topup-card">
        <div className="op-kicker">BANK TRANSFER TOP-UP</div><h2>Add wallet credit</h2>
        {instructions?.bankName&&instructions?.accountName&&instructions?.accountNumber
          ? <p>Transfer to {instructions.bankName} · {instructions.accountName}, account {instructions.accountNumber}. Fibra credits the wallet after an admin verifies the transfer.</p>
          : <Notice bad>Fibra has not configured its receiving bank details. Top-ups are unavailable until platform staff add them.</Notice>}
        <form onSubmit={submitTopup}>
          <label>Amount (IDR)<input data-testid="input-wallet-topup-amount" type="number" min="1" max="1000000000" step="1" required value={amount} onChange={event=>setAmount(event.target.value)}/></label>
          <label>Bank transfer reference<input data-testid="input-wallet-topup-reference" maxLength={180} minLength={3} required value={bankReference} onChange={event=>setBankReference(event.target.value)} placeholder="Use the reference shown by your bank"/></label>
          <button className="op-button" data-testid="button-submit-wallet-topup" disabled={!instructions?.bankName||topup.isPending}>{topup.isPending?"Submitting…":"Submit transfer for review"}</button>
        </form>
      </section>
      <section className="settings-card referral-card">
        <div className="op-kicker">FIBRA INVITATIONS</div><h2>Invite an ISP or network provider</h2>
        <p>Your referral earns the configured wallet credit after the invited workspace completes its first confirmed payment.</p>
        {referralsQuery.isLoading?<div className="op-skeleton"><i/></div>:referralsQuery.isError?<Notice bad>{errText(referralsQuery.error)}</Notice>:<>
          <label>Your referral code<input readOnly value={String(referrals.code||"")} data-testid="text-referral-code"/></label>
          <label>Invitation link<input readOnly value={shareLink} data-testid="text-referral-link"/></label>
          <button type="button" className="op-button secondary" data-testid="button-copy-referral-link" disabled={!shareLink} onClick={()=>void copyLink()}>{copyNotice||"Copy referral link"}</button>
          <div className="op-section-heading"><div><div className="op-kicker">INVITATION ACTIVITY</div><h2>Referred workspaces</h2></div><span>{referralRows.length} referrals</span></div>
          {referralRows.length?referralRows.map((referral,index)=><article className="reservation-row" key={String(referral.id||index)} data-testid={`row-wallet-referral-${referral.id||index}`}>
            <div><b>{referral.referredWorkspaceName||"New workspace"}</b><small>{referral.referredWorkspaceKind==="provider"?"Network provider":"ISP"} · Invited {stamp(referral.createdAt)}</small></div>
            <strong>{fmtMoney(Number(referral.rewardAmount||0),referral.currency||"IDR")}</strong>
            <span className="status-chip">{referral.status==="rewarded"?"Reward credited":"Awaiting first payment"}</span>
          </article>):<div className="op-empty"><UsersRound/><b>No referrals yet</b><span>Share your link to invite ISPs and network providers.</span></div>}
        </>}
      </section>
      </div>
      <div className="wallet-history-grid">
      <section className="wallet-history-card" data-testid="section-wallet-topups">
        <div className="op-section-heading"><div><div className="op-kicker">BANK TRANSFER HISTORY</div><h2>Top-up requests</h2></div><span>{topUps.length} requests</span></div>
        {topUps.length?topUps.map((request,index)=><article className="reservation-row" key={String(request.id||index)} data-testid={`row-wallet-topup-${request.id||index}`}>
          <div><b>{request.bankReference}</b><small>Submitted {stamp(request.submittedAt)}{request.reviewNote?` · ${request.reviewNote}`:""}</small></div>
          <strong>{fmtMoney(Number(request.amount),request.currency||"IDR")}</strong>
          <span className="status-chip">{request.status==="confirmed"?"Credited":request.status==="rejected"?"Rejected":"Under review"}</span>
        </article>):<div className="op-empty"><Banknote/><b>No top-ups submitted</b><span>New bank-transfer requests will appear here for review.</span></div>}
      </section>
      <section className="wallet-history-card" data-testid="section-wallet-ledger">
        <div className="op-section-heading"><div><div className="op-kicker">APPEND-ONLY RECORD</div><h2>Ledger entries</h2></div><span>{ledger.length} entries</span></div>
        {ledger.length?ledger.map((entry,index)=><article className="reservation-row" key={entry.id||index} data-testid={`row-wallet-ledger-${entry.id||index}`}>
          <div><b>{entry.type||"Wallet entry"}</b><small>{entry.reference||entry.orderId||"—"} · {stamp(entry.createdAt)}</small></div>
          <strong className={Number(entry.amount)<0?"ledger-debit":"ledger-credit"}>{fmtMoney(Number(entry.amount),entry.currency||data.currency||"IDR")}</strong>
          <span className="status-chip">{entry.type||"posted"}</span>
        </article>):<div className="op-empty"><Wallet/><b>No ledger entries yet</b><span>Top-ups, referral credits and wallet usage are recorded here.</span></div>}
      </section>
      </div>
    </>}
  </div>;
}

export function AdminOperations(){
  const kyb=useListKybProfiles();const settlements=useListAdminSettlements();const admin=useGetAdminData();const paymentSettings=useGetPlatformPaymentSettings();
  const transferEmailAlerts=useListAdminTransferEmailAlerts({query:{refetchInterval:60_000}});
  const review=useReviewKybProfile();const release=useReleaseSettlement();const credit=useCreditIspWallet();const [tab,setTab]=useState("kyb");const [selected,setSelected]=useState<Row|null>(null);const [transferHistoryClaimId,setTransferHistoryClaimId]=useState("");const transferHistory=useListInvoicePaymentNotificationAttempts(transferHistoryClaimId,{query:{enabled:Boolean(transferHistoryClaimId),refetchInterval:transferHistoryClaimId?5000:false}});const [walletId,setWalletId]=useState("");const [note,setNote]=useState("");const [amount,setAmount]=useState("");const [confirmation,setConfirmation]=useState(false);const [message,setMessage]=useState("");const [feeProviderId,setFeeProviderId]=useState("");const [feeFromDate,setFeeFromDate]=useState("");const [feeToDate,setFeeToDate]=useState("");const [selectedFeePresetId,setSelectedFeePresetId]=useState("");const [feePresetName,setFeePresetName]=useState("");const qc=useQueryClient();
  const walletTopups=useListAdminWalletTopups({query:{enabled:tab==="wallets",queryKey:getListAdminWalletTopupsQueryKey()}});
  const walletReferralExports=useGetAdminWalletReferralExports({query:{enabled:tab==="wallets"||tab==="referrals",queryKey:getGetAdminWalletReferralExportsQueryKey()}});
  const referralSettings=useGetAdminReferralSettings({query:{enabled:tab==="referrals",queryKey:getGetAdminReferralSettingsQueryKey()}});
  const referrals=useListAdminReferrals({query:{enabled:tab==="referrals",queryKey:getListAdminReferralsQueryKey()}});
  const feePresetsQuery=useListProviderFeeExportPresets({query:{enabled:tab==="payments"}});
  const createFeePreset=useCreateProviderFeeExportPreset();
  const updateFeePreset=useUpdateProviderFeeExportPreset();
  const deleteFeePreset=useDeleteProviderFeeExportPreset();
  const reviewTopup=useReviewWalletTopup();const updateReferralSettings=useUpdateAdminReferralSettings();
  const [ispReferralReward,setIspReferralReward]=useState("0");const [providerReferralReward,setProviderReferralReward]=useState("0");
  useEffect(()=>{const settings=referralSettings.data as Row|undefined;if(settings){setIspReferralReward(String(settings.ispRewardAmount??0));setProviderReferralReward(String(settings.providerRewardAmount??0))}},[referralSettings.data]);
  const feeExport=useGetProviderFeeExports({
    providerOrganizationId:feeProviderId||undefined,
    fromDate:feeFromDate||undefined,
    toDate:feeToDate||undefined,
  },{query:{enabled:tab==="payments"}});
  const feePresets=asRows(feePresetsQuery.data);
  const entries=asRows(kyb.data), pays=asRows(settlements.data);const ispWallets=asRows((admin.data as Row|undefined)?.organizations).filter(org=>org.kind==="isp");const adminData=admin.data as Row|undefined;const invoicePayments=asRows(adminData?.invoicePayments);const feeReceivables=asRows(adminData?.providerFeeReceivables);const feePayments=asRows(adminData?.providerFeePayments);const feeDisputes=asRows(adminData?.providerFeeDisputes);const paymentReview=useReviewInvoicePayment();const recordRefund=useRecordInvoicePaymentRefund();const retryPaymentEmail=useRetryInvoicePaymentNotification();const feePaymentReview=useReviewProviderFeePayment();const feeDisputeReview=useReviewProviderFeeDispute();const updatePaymentSettings=useUpdatePlatformPaymentSettings();const invalidate=()=>{void qc.invalidateQueries({queryKey:getListKybProfilesQueryKey()});void qc.invalidateQueries({queryKey:getListAdminSettlementsQueryKey()});void qc.invalidateQueries({queryKey:getListProviderSettlementsQueryKey()});void qc.invalidateQueries({queryKey:getGetAdminDataQueryKey()});void qc.invalidateQueries({queryKey:getListAdminTransferEmailAlertsQueryKey()});void qc.invalidateQueries({queryKey:getGetPlatformPaymentSettingsQueryKey()});void qc.invalidateQueries({queryKey:getListAdminWalletTopupsQueryKey()});void qc.invalidateQueries({queryKey:getGetAdminReferralSettingsQueryKey()});void qc.invalidateQueries({queryKey:getListAdminReferralsQueryKey()});};
  const recordInvoiceRefund=(claim:Row)=>{
    const refunds=asRows(claim.refunds);
    const refunded=refunds.reduce((sum,refund)=>sum+Number(refund.amount||0),0);
    const remaining=Math.max(0,Number(claim.amount||0)-refunded);
    if(!window.confirm(`Confirm the refund was verified in the bank record? Up to ${fmtMoney(remaining,claim.currency||"IDR")} remains refundable. The paid invoice and original transfer review will not change.`))return;
    const rawAmount=window.prompt(`Verified refund amount (maximum ${remaining.toFixed(2)} ${claim.currency||"IDR"})`);
    if(rawAmount===null)return;
    const refundAmount=Number(rawAmount);
    if(!Number.isFinite(refundAmount)||refundAmount<=0||refundAmount>remaining){setMessage("Enter a refund amount greater than zero and no more than the remaining payment.");return;}
    const bankReference=window.prompt("Bank refund reference")?.trim()||"";
    if(bankReference.length<3){setMessage("Enter a bank refund reference of at least 3 characters.");return;}
    const refundNote=window.prompt("Refund note")?.trim()||"";
    if(refundNote.length<3){setMessage("Enter a refund note of at least 3 characters.");return;}
    recordRefund.mutate({id:String(claim.id),data:{amount:refundAmount,bankReference,note:refundNote}},{onSuccess:()=>{setMessage("Verified refund adjustment recorded. The original payment review remains unchanged.");invalidate()},onError:error=>setMessage(errText(error))});
  };
  const retryTransferDecisionEmail=(claimId:string)=>retryPaymentEmail.mutate({id:claimId},{onSuccess:()=>{setMessage("Transfer decision email queued for retry. Its alert stays open until delivery succeeds.");invalidate()},onError:error=>setMessage(errText(error))});
  const exportReceivables=asRows(feeExport.data?.providerFeeReceivables);
  const exportPaymentReviews=asRows(feeExport.data?.providerFeePayments);
  const providerOrganizations=asRows(adminData?.organizations).filter(org=>org.kind==="provider");
  const clearFeeExportFilters=()=>{setFeeProviderId("");setFeeFromDate("");setFeeToDate("");setSelectedFeePresetId("");};
  const invalidateFeePresets=()=>void qc.invalidateQueries({queryKey:getListProviderFeeExportPresetsQueryKey()});
  const saveFeePreset=()=>{
    const name=feePresetName.trim();
    if(!name){setMessage("Enter a name before saving this provider fee filter.");return;}
    createFeePreset.mutate({data:{
      name,
      providerOrganizationId:feeProviderId||null,
      fromDate:feeFromDate||null,
      toDate:feeToDate||null,
    }},{onSuccess:preset=>{setSelectedFeePresetId(preset.id);setFeePresetName("");setMessage("Provider fee filter preset saved.");invalidateFeePresets()},onError:error=>setMessage(`Could not save this preset: ${errText(error)}`)});
  };
  const renameFeePreset=()=>{
    const preset=feePresets.find(row=>row.id===selectedFeePresetId);
    if(!preset)return;
    const name=window.prompt("Rename this provider fee filter preset",String(preset.name||""))?.trim();
    if(!name)return;
    updateFeePreset.mutate({id:String(preset.id),data:{name}},{onSuccess:()=>{setMessage("Provider fee filter preset renamed.");invalidateFeePresets()},onError:error=>setMessage(`Could not rename this preset: ${errText(error)}`)});
  };
  const removeFeePreset=()=>{
    const preset=feePresets.find(row=>row.id===selectedFeePresetId);
    if(!preset||!window.confirm(`Remove the saved provider fee filter "${preset.name}"?`))return;
    deleteFeePreset.mutate({id:String(preset.id)},{onSuccess:()=>{setSelectedFeePresetId("");setMessage("Provider fee filter preset removed.");invalidateFeePresets()},onError:error=>setMessage(`Could not remove this preset: ${errText(error)}`)});
  };
  const selectFeePreset=(id:string)=>{
    setSelectedFeePresetId(id);
    const preset=feePresets.find(row=>row.id===id);
    if(!preset)return;
    setFeeProviderId(String(preset.providerOrganizationId||""));
    setFeeFromDate(String(preset.fromDate||""));
    setFeeToDate(String(preset.toDate||""));
    setMessage(`Applied "${preset.name}" to both provider fee exports.`);
  };
  const exportFeeReceivables = () => {
    const rows = mapFeeReceivableRows(exportReceivables, feePayments);
    downloadCsv(`fibra-provider-fee-receivables-${new Date().toISOString().slice(0, 10)}.csv`, feeReceivableCsvHeaders, rows);
  };
  const exportFeePaymentReviews = () => {
    const rows = mapFeePaymentReviewRows(exportPaymentReviews, feeReceivables);
    downloadCsv(`fibra-provider-fee-payment-reviews-${new Date().toISOString().slice(0, 10)}.csv`, feePaymentReviewCsvHeaders, rows);
  };
  const walletExportData=walletReferralExports.data as Row|undefined;
  const exportWalletTopups=asRows(walletExportData?.topups);
  const exportWalletLedger=asRows(walletExportData?.ledgerEntries);
  const exportReferralRewards=asRows(walletExportData?.referrals);
  const exportWalletTopupsCsv=()=>downloadCsv(
    `fibra-wallet-topups-${new Date().toISOString().slice(0,10)}.csv`,
    walletTopupCsvHeaders,
    mapWalletTopupRows(exportWalletTopups),
  );
  const exportWalletLedgerCsv=()=>downloadCsv(
    `fibra-wallet-ledger-${new Date().toISOString().slice(0,10)}.csv`,
    walletLedgerCsvHeaders,
    mapWalletLedgerRows(exportWalletLedger),
  );
  const exportReferralRewardsCsv=()=>downloadCsv(
    `fibra-referral-rewards-${new Date().toISOString().slice(0,10)}.csv`,
    referralRewardCsvHeaders,
    mapReferralRewardRows(exportReferralRewards),
  );
  const reviewFeePayment=(claim:Row,decision:"confirmed"|"rejected")=>{
    if(decision==="confirmed"&&!window.confirm("Confirm that this provider fee transfer appears in the Fibra bank statement? This records reconciliation only."))return;
    const reviewNote=window.prompt("Optional reconciliation note")||"";
    feePaymentReview.mutate({id:String(claim.id),data:{decision,note:reviewNote} as never},{onSuccess:()=>{setMessage(decision==="confirmed"?"Provider fee payment confirmed.":"Provider fee payment rejected; fee remains outstanding.");invalidate()},onError:e=>setMessage(errText(e))});
  };
  const resolveFeeDispute=(dispute:Row,decision:"upheld"|"dismissed")=>{
    const impact=decision==="upheld"?"Uphold the dispute and waive this commission fee?":"Dismiss the dispute and keep the commission fee payable?";
    if(!window.confirm(impact))return;
    const resolutionNote=window.prompt("Record the resolution outcome (required)")?.trim()||"";
    if(resolutionNote.length<3){setMessage("Add a resolution note of at least 3 characters.");return;}
    feeDisputeReview.mutate({id:String(dispute.id),data:{decision,note:resolutionNote} as never},{onSuccess:()=>{setMessage(decision==="upheld"?"Dispute upheld; commission fee waived.":"Dispute dismissed; commission fee is outstanding.");invalidate()},onError:e=>setMessage(errText(e))});
  };
  const reviewWalletTopup=(request:Row,decision:"confirmed"|"rejected")=>{
    if(decision==="confirmed"&&!window.confirm(`Confirm ${fmtMoney(request.amount,request.currency||"IDR")} transfer ${request.bankReference} against Fibra's bank statement? This adds credit to the ${request.organizationKind} wallet.`))return;
    const reviewNote=window.prompt("Optional review note")||"";
    reviewTopup.mutate({id:String(request.id),data:{decision,note:reviewNote} as never},{onSuccess:()=>{setMessage(decision==="confirmed"?"Top-up confirmed and credited to the workspace wallet.":"Top-up request rejected.");invalidate()},onError:error=>setMessage(errText(error))});
  };
  const saveReferralRewards=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    updateReferralSettings.mutate({data:{ispRewardAmount:Number(ispReferralReward),providerRewardAmount:Number(providerReferralReward)} as never},{onSuccess:()=>{setMessage("Referral reward amounts saved. These amounts apply to new referrals.");invalidate()},onError:error=>setMessage(errText(error))});
  };
  return <div className="operations-page admin-ops"><OpHeader kicker="PLATFORM · GOVERNANCE" title="Review and reconcile." desc="Workspace-wide records, KYB decisions, manually confirmed credits, referral rewards and supplier settlement release."/>
    {transferEmailAlerts.isError&&<Notice bad>Could not load transfer decision email alerts. Retry to check for unresolved delivery failures.</Notice>}
    {transferEmailAlerts.data&&transferEmailAlerts.data.length>0&&<section className="transfer-email-alert" role="alert" aria-live="assertive">
      <header><CircleAlert size={18}/><div><b>Transfer decision emails need attention</b><span>{transferEmailAlerts.data.length} notification{transferEmailAlerts.data.length===1?"":"s"} have exhausted automatic retries. Alerts stay open until delivery succeeds.</span></div></header>
      {transferEmailAlerts.data.map(alert=><article key={alert.notificationId}>
        <div><b>Invoice {alert.invoiceNumber} · {alert.bankReference}</b><small>Claim {alert.claimId} · {alert.status==="failed"?"Delivery failed":alert.status==="sending"?"Retry in progress":"Retry queued"} · Error: {alert.deliveryErrorCode.replaceAll("_"," ")}</small><button type="button" className="text-action" onClick={()=>setTransferHistoryClaimId(alert.claimId)}>View attempt history</button></div>
        {alert.paymentMode==="fibra_managed"&&alert.status==="failed"
          ?<button className="op-button secondary" disabled={retryPaymentEmail.isPending} onClick={()=>retryTransferDecisionEmail(alert.claimId)}>Retry email</button>
          :alert.paymentMode==="direct_to_provider"
            ?<span className="transfer-email-alert-owner">The provider workspace must retry this email.</span>
            :null}
      </article>)}
    </section>}
    <nav className="op-tabs">{[["kyb","KYB review"],["payments","Bank transfers"],["settlements","Settlements"],["wallets","Wallet credits"],["referrals","Referrals"],["records","All-tenant records"]].map(([id,label])=><button key={id} className={tab===id?"selected":""} onClick={()=>setTab(id)}>{label}</button>)}</nav>{message&&<Notice bad={message.includes("could not")||message.includes("failed")||message.includes("not configured")}>{message}</Notice>}
    {tab==="kyb"&&<><QueryState loading={kyb.isLoading} error={kyb.isError} retry={()=>void kyb.refetch()}/>{!kyb.isLoading&&!kyb.isError&&(entries.length?entries.map((r,i)=><article className="admin-review-row" key={r.id||i}><div><span className="op-icon"><ShieldCheck size={16}/></span><div><b>{r.businessName||r.legalName||r.organizationName||"Business profile"}</b><small>{r.workspaceName||r.organizationId||"Workspace"} · {r.kybStatus||r.status||"draft"}</small></div></div><p>{r.registrationNumber||"Registration not supplied"} · License {r.telecomLicense||"—"} · ASN {r.asn||"—"}</p><button className="op-button secondary" onClick={()=>setSelected(r)}>Review profile</button></article>):<div className="op-empty"><ShieldCheck/><b>No KYB profiles to review</b><span>Submitted workspace profiles will be visible here.</span></div>)}</>}
    {tab==="settlements"&&<><QueryState loading={settlements.isLoading} error={settlements.isError} retry={()=>void settlements.refetch()}/>{!settlements.isLoading&&!settlements.isError&&(pays.length?pays.map((r,i)=><article className="reservation-row" key={r.id||i}><div><b>{r.providerName||"Supplier settlement"}</b><small>{r.periodStart} – {r.periodEnd} · {r.status}{r.bankReference?` · ${r.bankReference}`:""}</small></div><strong>{fmtMoney(r.netAmount,r.currency||"IDR")}</strong><button className="op-button" disabled={release.isPending||r.status==="released"} onClick={()=>{if(!window.confirm("Confirm that the supplier bank transfer was externally verified? This records the bank reference; it does not transfer funds."))return;const bankReference=window.prompt("Enter the external bank transfer reference.")?.trim();if(!bankReference)return;release.mutate({id:String(r.id),data:{bankReference} as never},{onSuccess:()=>{setMessage("Settlement release and bank reference recorded.");invalidate()},onError:e=>setMessage(errText(e))})}}>Release after bank confirmation</button></article>):<div className="op-empty"><Wallet/><b>No supplier settlements</b><span>Settlement release is a reconciliation record, not a transfer.</span></div>)}</>}
    {tab==="wallets"&&<div className="wallet-admin-layout">
      <section className="settings-card"><div className="op-kicker">BANK TRANSFER REQUESTS</div><h2>Workspace top-ups</h2><p>Confirm only after matching the submitted reference and amount against the bank statement. Credits apply once.</p>
        {walletReferralExports.isError&&<Notice bad>{errText(walletReferralExports.error)}</Notice>}
        <div className="wallet-export-actions">
          <button type="button" className="op-button secondary" data-testid="button-export-wallet-topups" disabled={walletReferralExports.isFetching||exportWalletTopups.length===0} onClick={exportWalletTopupsCsv}><Download size={14}/> Export top-ups ({exportWalletTopups.length})</button>
          <button type="button" className="op-button secondary" data-testid="button-export-wallet-ledger" disabled={walletReferralExports.isFetching||exportWalletLedger.length===0} onClick={exportWalletLedgerCsv}><Download size={14}/> Export wallet ledger ({exportWalletLedger.length})</button>
        </div>
        <p className="wallet-export-note">Each file keeps wallet activity separate. Amounts remain in IDR and are not netted against direct-to-provider invoices or supplier settlements.</p>
        {walletTopups.isLoading?<div className="op-skeleton"><i/></div>:walletTopups.isError?<Notice bad>{errText(walletTopups.error)}</Notice>:asRows(walletTopups.data).length?asRows(walletTopups.data).map((request,index)=><article className="payment-claim-row" key={request.id||index} data-testid={`row-admin-topup-${request.id||index}`}>
          <div><b>{request.organizationName||"Workspace"} · {request.organizationKind||"tenant"}</b><small>{request.bankReference} · {stamp(request.submittedAt)} · {request.status}</small>{request.reviewNote&&<small>Review note: {request.reviewNote}</small>}</div>
          <strong>{fmtMoney(request.amount,request.currency||"IDR")}</strong>
          {request.status==="pending"?<div className="payment-claim-actions"><button className="op-button secondary" data-testid={`button-reject-topup-${request.id}`} disabled={reviewTopup.isPending} onClick={()=>reviewWalletTopup(request,"rejected")}>Reject</button><button className="op-button" data-testid={`button-confirm-topup-${request.id}`} disabled={reviewTopup.isPending} onClick={()=>reviewWalletTopup(request,"confirmed")}>Confirm bank receipt</button></div>:<span className="status-chip">{request.status}</span>}
        </article>):<div className="op-empty"><Banknote/><b>No wallet top-ups</b><span>Submitted requests appear here for reconciliation.</span></div>}
      </section>
      <section className="settings-card"><div className="op-kicker">ADMINISTRATIVE CREDIT</div><h2>Record a verified ISP transfer</h2><p>Use this for an externally confirmed transfer that was not submitted through the workspace wallet form.</p><label>ISP wallet<select value={walletId} onChange={e=>setWalletId(e.target.value)}><option value="">Choose ISP workspace…</option>{ispWallets.map(org=><option key={org.id} value={org.id}>{org.name} · {org.id}</option>)}</select></label><label>Credit amount (IDR)<input type="number" min="1" step="1" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>External bank transfer reference<input value={note} onChange={e=>setNote(e.target.value)} placeholder="Bank reference"/></label><label className="confirm-check"><input type="checkbox" checked={confirmation} onChange={e=>setConfirmation(e.target.checked)}/> I verified the transfer in the bank record.</label><button className="op-button" disabled={!walletId||!amount||!note||!confirmation||credit.isPending} onClick={()=>credit.mutate({id:walletId,data:{amount:Number(amount),bankReference:note,idempotencyKey:crypto.randomUUID()} as never},{onSuccess:()=>{setMessage("Wallet credit recorded in the append-only ledger.");setAmount("");setNote("");setWalletId("");setConfirmation(false);invalidate()},onError:e=>setMessage(errText(e))})}>{credit.isPending?"Recording…":"Record manual wallet credit"}</button></section>
    </div>}
    {tab==="referrals"&&<div className="admin-payment-layout">
      <form className="settings-card" onSubmit={saveReferralRewards}><div className="op-kicker">REWARD POLICY</div><h2>Referral wallet credits</h2><p>Set the reward for the inviter when a newly referred workspace completes its first confirmed payment. New values apply to referrals created after the change.</p>
        <label>Inviter reward when referred workspace is an ISP (IDR)<input data-testid="input-isp-referral-reward" type="number" min="0" max="1000000000" step="1" value={ispReferralReward} onChange={event=>setIspReferralReward(event.target.value)}/></label>
        <label>Inviter reward when referred workspace is a provider (IDR)<input data-testid="input-provider-referral-reward" type="number" min="0" max="1000000000" step="1" value={providerReferralReward} onChange={event=>setProviderReferralReward(event.target.value)}/></label>
        <button className="op-button" data-testid="button-save-referral-rewards" disabled={updateReferralSettings.isPending||referralSettings.isLoading}>{updateReferralSettings.isPending?"Saving…":"Save reward settings"}</button>
      </form>
      <section className="settings-card"><div className="op-kicker">REFERRAL AUDIT</div><h2>Workspace invitations</h2><p>Rewards are recorded once in the inviter's wallet ledger after the first confirmed payment.</p>
        {walletReferralExports.isError&&<Notice bad>{errText(walletReferralExports.error)}</Notice>}
        <div className="wallet-export-actions">
          <button type="button" className="op-button secondary" data-testid="button-export-referral-rewards" disabled={walletReferralExports.isFetching||exportReferralRewards.length===0} onClick={exportReferralRewardsCsv}><Download size={14}/> Export referral rewards ({exportReferralRewards.length})</button>
        </div>
        <p className="wallet-export-note">The export includes first-payment status and the linked ledger credit reference. Referral amounts remain in IDR.</p>
        {referrals.isLoading?<div className="op-skeleton"><i/></div>:referrals.isError?<Notice bad>{errText(referrals.error)}</Notice>:asRows(referrals.data).length?asRows(referrals.data).map((referral,index)=><article className="payment-claim-row" key={referral.id||index}>
          <div><b>{referral.referrerWorkspace?.name||"Referring workspace"} → {referral.referredWorkspace?.name||"New workspace"}</b><small>{referral.referredWorkspace?.kind||"workspace"} · Code {referral.referralCode} · Created {stamp(referral.createdAt)}</small>{referral.firstPaymentReference&&<small>First payment: {referral.firstPaymentReference}</small>}</div>
          <strong>{fmtMoney(referral.rewardAmount,referral.currency||"IDR")}</strong>
          <span className="status-chip">{referral.status==="rewarded"?"Rewarded":"Awaiting first payment"}</span>
        </article>):<div className="op-empty"><UsersRound/><b>No referral activity yet</b><span>Referral sign-ups will appear here.</span></div>}
      </section>
    </div>}
     {tab==="payments"&&<div className="admin-payment-layout">
       <PlatformPaymentSettings data={paymentSettings.data as Row|undefined} loading={paymentSettings.isLoading} pending={updatePaymentSettings.isPending} onSave={account=>updatePaymentSettings.mutate({data:account as never},{onSuccess:()=>{setMessage("Fibra bank account saved.");invalidate()},onError:e=>setMessage(errText(e))})}/>
       <section className="settings-card"><div className="op-kicker">TRANSFER RECONCILIATION</div><h2>Bank transfer claims</h2><p>Review the Fibra bank statement before confirming. Direct-to-provider claims are reviewed by that provider.</p>{invoicePayments.length?invoicePayments.slice(0,50).map((claim,i)=>{const refunds=asRows(claim.refunds);return <article className="payment-claim-row" key={claim.id||i}><div><b>{claim.bankReference||"Bank reference"}</b><small>Invoice {claim.invoiceNumber||String(claim.invoiceId||"").slice(0,8)} · {claim.paymentMode==="fibra_managed"?"Fibra-managed":"Direct to provider"} · {claim.status}</small>{claim.notification&&<small>Email {claim.notification.status==="sent"?"sent":claim.notification.status==="failed"?`failed${claim.notification.deliveryErrorCode?` · ${String(claim.notification.deliveryErrorCode).replaceAll("_"," ")}`:""}`:claim.notification.status==="sending"?"sending":"queued"}</small>}<button type="button" className="text-action" onClick={()=>setTransferHistoryClaimId(String(claim.id))}>View attempt history</button>{refunds.map(refund=><small key={refund.id}>Refund {fmtMoney(refund.amount,refund.currency||claim.currency||"IDR")} · {refund.bankReference} · {stamp(refund.recordedAt)} · {refund.note}</small>)}</div><strong>{fmtMoney(claim.amount,claim.currency||"IDR")}</strong>{claim.notification?.status==="failed"&&claim.paymentMode==="fibra_managed"&&<button className="op-button secondary" disabled={retryPaymentEmail.isPending} onClick={()=>retryTransferDecisionEmail(String(claim.id))}>Retry email</button>}{claim.notification?.status==="failed"&&claim.paymentMode==="direct_to_provider"&&<span className="payment-receiver-note">Provider must retry</span>}{claim.status==="pending"&&claim.paymentMode==="fibra_managed"?<div className="payment-claim-actions"><button className="op-button secondary" disabled={paymentReview.isPending} onClick={()=>{const reviewNote=window.prompt("Optional reconciliation note")||"";paymentReview.mutate({id:String(claim.id),data:{decision:"rejected",note:reviewNote} as never},{onSuccess:()=>{setMessage("Transfer claim rejected.");invalidate()},onError:e=>setMessage(errText(e))})}}>Reject</button><button className="op-button" disabled={paymentReview.isPending} onClick={()=>{if(!window.confirm("Confirm the matching transfer in the Fibra bank statement? This records payment; it does not transfer money."))return;const reviewNote=window.prompt("Optional reconciliation note")||"";paymentReview.mutate({id:String(claim.id),data:{decision:"confirmed",note:reviewNote} as never},{onSuccess:()=>{setMessage("Transfer confirmed and invoice marked paid.");invalidate()},onError:e=>setMessage(errText(e))})}}>Confirm receipt</button></div>:claim.status==="confirmed"&&claim.paymentMode==="fibra_managed"&&Number(claim.amount)>refunds.reduce((sum,refund)=>sum+Number(refund.amount||0),0)?<button className="op-button secondary" disabled={recordRefund.isPending} onClick={()=>recordInvoiceRefund(claim)}>{recordRefund.isPending?"Recording refund…":"Record verified refund"}</button>:claim.paymentMode==="direct_to_provider"?<span className="payment-receiver-note">Provider review</span>:null}</article>}):<div className="op-empty"><Banknote/><b>No transfer claims yet</b><span>ISP payment references will appear here.</span></div>}
        <div className="provider-fee-admin"><div className="provider-fee-admin-heading"><div><div className="op-kicker">SEPARATE PROVIDER FEES</div><h2>Commission receivables</h2><p>These fees are owed by providers after they confirm direct ISP transfers; they are not part of ISP invoices or supplier settlements.</p></div></div>
         <div className="provider-fee-export-filters">
          <label>Provider<select aria-label="Filter exports by provider" value={feeProviderId} onChange={e=>setFeeProviderId(e.target.value)}><option value="">All providers</option>{providerOrganizations.map(org=><option key={org.id} value={org.id}>{org.name}</option>)}</select></label>
          <label>From date<input aria-label="Filter exports from date" type="date" value={feeFromDate} onChange={e=>setFeeFromDate(e.target.value)}/></label>
          <label>To date<input aria-label="Filter exports through date" type="date" value={feeToDate} onChange={e=>setFeeToDate(e.target.value)}/></label>
          <button type="button" className="op-button secondary" onClick={clearFeeExportFilters} disabled={!feeProviderId&&!feeFromDate&&!feeToDate&&!selectedFeePresetId}>Clear filters</button>
         </div>
         <div className="provider-fee-preset-controls">
          <label>Saved filter<select aria-label="Apply a saved provider fee filter" value={selectedFeePresetId} disabled={feePresetsQuery.isLoading} onChange={event=>selectFeePreset(event.target.value)}><option value="">Choose a saved filter…</option>{feePresets.map(preset=><option key={String(preset.id)} value={String(preset.id)}>{String(preset.name)}</option>)}</select></label>
          <label>New preset name<input aria-label="Name for saved provider fee filter" maxLength={80} value={feePresetName} onChange={event=>setFeePresetName(event.target.value)} placeholder="e.g. December reconciliation"/></label>
          <button type="button" className="op-button secondary" onClick={saveFeePreset} disabled={!feePresetName.trim()||createFeePreset.isPending}>{createFeePreset.isPending?"Saving…":"Save current filters"}</button>
          <button type="button" className="op-button secondary" onClick={renameFeePreset} disabled={!selectedFeePresetId||updateFeePreset.isPending}>{updateFeePreset.isPending?"Renaming…":"Rename selected"}</button>
          <button type="button" className="op-button secondary" onClick={removeFeePreset} disabled={!selectedFeePresetId||deleteFeePreset.isPending}>{deleteFeePreset.isPending?"Removing…":"Remove selected"}</button>
         </div>
         {feePresetsQuery.isError&&<Notice bad>Could not load saved provider fee filters: {errText(feePresetsQuery.error)}</Notice>}
         <p className="provider-fee-export-note">Leave filters blank to export all providers and dates. Dates are inclusive; receivables use fee creation date and payment reviews use transfer submission date.</p>
         {feeExport.isFetching?<div className="op-skeleton"><i/></div>:feeExport.isError?<Notice bad>{errText(feeExport.error)}</Notice>:<div className="provider-fee-export-actions"><button type="button" className="op-button secondary" data-testid="button-export-fee-receivables" aria-label="Export provider fee receivables as CSV" disabled={exportReceivables.length===0} onClick={exportFeeReceivables}><Download size={14}/> Export receivables ({exportReceivables.length})</button><button type="button" className="op-button secondary" data-testid="button-export-fee-payment-reviews" aria-label="Export provider fee payment reviews as CSV" disabled={exportPaymentReviews.length===0} onClick={exportFeePaymentReviews}><Download size={14}/> Export payment reviews ({exportPaymentReviews.length})</button></div>}
         {feeReceivables.length?feeReceivables.slice(0,50).map((fee,i)=>{
           const claim=feePayments.find(payment=>payment.receivableId===fee.id);
            const disputes=feeDisputes.filter(dispute=>dispute.receivableId===fee.id);
            const activeDispute=disputes.find(dispute=>dispute.status==="pending");
            return <article className="payment-claim-row provider-fee-admin-row" key={fee.id||i}><div><b>{fee.providerName||"Provider"} · Invoice {fee.invoiceNumber||String(fee.invoiceId||"").slice(0,8)}</b><small>{fee.commissionBps/100}% of {fmtMoney(fee.invoiceAmount,fee.currency||"IDR")} · {fee.status}{claim?` · ${claim.bankReference} (${claim.status})`:""}</small>{disputes.map(dispute=><span className="provider-fee-admin-dispute" key={dispute.id}><b>{dispute.status==="pending"?"Open dispute":"Resolved dispute"} · {stamp(dispute.submittedAt)}</b><span>Provider reason: {dispute.reason}</span>{dispute.resolution&&<span>Outcome: {dispute.resolution} · {dispute.resolutionNote}</span>}</span>)}</div><strong>{fmtMoney(fee.feeAmount,fee.currency||"IDR")}</strong>{activeDispute?<div className="payment-claim-actions"><button className="op-button secondary" disabled={feeDisputeReview.isPending} onClick={()=>resolveFeeDispute(activeDispute,"dismissed")}>Dismiss · fee remains due</button><button className="op-button" disabled={feeDisputeReview.isPending} onClick={()=>resolveFeeDispute(activeDispute,"upheld")}>Uphold · waive fee</button></div>:claim?.status==="pending"?<div className="payment-claim-actions"><button className="op-button secondary" disabled={feePaymentReview.isPending} onClick={()=>reviewFeePayment(claim,"rejected")}>Reject</button><button className="op-button" disabled={feePaymentReview.isPending} onClick={()=>reviewFeePayment(claim,"confirmed")}>Confirm fee receipt</button></div>:null}</article>;
         }):<div className="op-empty"><Banknote/><b>No provider fee receivables</b><span>Fees will appear after providers confirm direct invoice payments with a commission rate configured.</span></div>}
       </div></section>
     </div>}
    {tab==="records"&&<AdminRecords query={admin}/>}
    {selected&&tab==="kyb"&&<div className="op-modal-backdrop"><section className="op-modal"><header><div><div className="op-kicker">KYB REVIEW</div><h2>{selected.businessName||selected.legalName||"Business profile"}</h2></div><button className="icon-close" onClick={()=>setSelected(null)}><X size={17}/></button></header><div className="kyb-details">{Object.entries(selected).filter(([k])=>k!=="id").map(([k,v])=><div key={k}><small>{k}</small><b>{typeof v==="object"?JSON.stringify(v):String(v??"—")}</b></div>)}</div><label>Reviewer note<input value={note} onChange={e=>setNote(e.target.value)}/></label><footer><button className="op-button secondary" onClick={()=>setSelected(null)}>Close</button><button className="op-button secondary" disabled={review.isPending||!selected.organizationId} onClick={()=>review.mutate({id:String(selected.organizationId),data:{status:"rejected",note} as never},{onSuccess:()=>{setSelected(null);setMessage("KYB profile rejected.");invalidate()},onError:e=>setMessage(errText(e))})}>Request changes</button><button className="op-button" disabled={review.isPending||!selected.organizationId} onClick={()=>review.mutate({id:String(selected.organizationId),data:{status:"approved",note} as never},{onSuccess:()=>{setSelected(null);setMessage("KYB profile approved.");invalidate()},onError:e=>setMessage(errText(e))})}>Approve</button></footer></section></div>}
    {transferHistoryClaimId&&<div className="op-modal-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)setTransferHistoryClaimId("")}}><section className="op-modal transfer-attempt-history" role="dialog" aria-modal="true" aria-labelledby="transfer-attempt-history-title"><header><div><div className="op-kicker">DELIVERY AUDIT</div><h2 id="transfer-attempt-history-title">Transfer email attempts</h2></div><button className="icon-close" aria-label="Close attempt history" onClick={()=>setTransferHistoryClaimId("")}><X size={17}/></button></header>{transferHistory.isLoading?<QueryState loading error={false} retry={()=>undefined}/>:transferHistory.isError?<Notice bad>{errText(transferHistory.error)}</Notice>:transferHistory.data?.length?<div className="transfer-attempt-list">{transferHistory.data.map(attempt=><article key={attempt.id}><div><b>Attempt {attempt.attemptNumber} · {attempt.outcome.replaceAll("_"," ")}</b><small>Started {stamp(attempt.attemptedAt)}{attempt.completedAt?` · Finished ${stamp(attempt.completedAt)}`:""}</small>{attempt.errorCode&&<small>Error: {attempt.errorCode.replaceAll("_"," ")}</small>}</div></article>)}</div>:<div className="op-empty"><Clock3/><b>No email attempts yet</b><span>Delivery attempts will appear here after the worker starts sending.</span></div>}</section></div>}
  </div>;
}

function PlatformPaymentSettings({data,loading,pending,onSave}:{data:Row|undefined;loading:boolean;pending:boolean;onSave:(value:Row)=>void}){
  const [draft,setDraft]=useState<Row>({});
  useEffect(()=>setDraft(data||{}),[data]);
  if(loading)return <div className="settings-card"><QueryState loading error={false} retry={()=>undefined}/></div>;
  return <form className="settings-card platform-payment-settings" onSubmit={event=>{event.preventDefault();onSave({
    bankName:String(draft.bankName||"").trim()||null,
    accountName:String(draft.accountName||"").trim()||null,
    accountNumber:String(draft.accountNumber||"").trim()||null,
  })}}>
    <div className="op-kicker">FIBRA RECEIVING ACCOUNT</div><h2>Managed-payment destination</h2>
    <p>These instructions are shown on Fibra-managed invoices and to providers paying separate commission receivables. Changes apply to new invoices and pending fee payments.</p>
    <label>Bank name<input maxLength={120} value={draft.bankName??""} onChange={e=>setDraft((d:Row)=>({...d,bankName:e.target.value}))}/></label>
    <label>Account holder<input maxLength={120} value={draft.accountName??""} onChange={e=>setDraft((d:Row)=>({...d,accountName:e.target.value}))}/></label>
    <label>Account number<input maxLength={80} value={draft.accountNumber??""} onChange={e=>setDraft((d:Row)=>({...d,accountNumber:e.target.value}))}/></label>
    <button className="op-button" disabled={pending}>{pending?"Saving…":"Save Fibra account"}</button>
  </form>;
}

function AdminRecords({query}:{query:{data?:unknown;isLoading:boolean;isError:boolean;refetch:()=>unknown}}){
  const data=(query.data||{}) as Row;const update=useUpdateAdminResource();const remove=useDeleteAdminResource();const qc=useQueryClient();
  const [editing,setEditing]=useState<{entity:string;row:Row}|null>(null);const [draft,setDraft]=useState("");const [error,setError]=useState("");
   const keys=["organizations","memberships","demarcations","groups","groupLinks","odps","ports","priceRules","subscriptions","invoices","reminders","invoicePayments","businessProfiles","reservations","orders","orderEvents","workOrders","installationProofs","walletAccounts","ledgerTransactions","tickets","ticketMessages","providerSettings","settlements","auditLogs"];
  const entity=(key:string)=>({organizations:"organization",memberships:"membership",demarcations:"demarcation",groups:"group",odps:"odp",ports:"port",priceRules:"priceRule",subscriptions:"subscription",invoices:"invoice",reminders:"reminder",businessProfiles:"businessProfile",providerSettings:"providerSettings",tickets:"ticket",ticketMessages:"ticketMessage"}[key]);
  const recordId=(row:Row)=>String(row.id??row.organizationId??"");
  const save=(e:FormEvent)=>{e.preventDefault();if(!editing)return;try{const body=JSON.parse(draft);if(!body||Array.isArray(body)||typeof body!=="object")throw new Error("Enter an editable JSON object.");update.mutate({entity:editing.entity as never,id:recordId(editing.row),data:body as never},{onSuccess:()=>{setEditing(null);void qc.invalidateQueries({queryKey:getGetAdminDataQueryKey()})},onError:e=>setError(errText(e))})}catch(e){setError(errText(e))}};
  return <><QueryState loading={query.isLoading} error={query.isError} retry={()=>void query.refetch()}/>{!query.isLoading&&!query.isError&&<div className="admin-record-list">{keys.map(key=><section key={key}><header><b>{key.replace(/[A-Z]/g,s=>` ${s.toLowerCase()}`)}</b><span>{asRows(data[key]).length} records</span></header><div>{asRows(data[key]).map((r,i)=><article key={recordId(r)||i}><div><b>{r.name||r.invoiceNumber||r.circuitId||r.action||r.userId||r.id||r.organizationId||"Record"}</b><small>{r.kind||r.kybStatus||r.state||r.status||r.periodStart||r.createdAt||"Tenant record"}</small></div>{entity(key)&&recordId(r)&&<div className="admin-record-actions"><button onClick={()=>{setEditing({entity:entity(key)!,row:r});setDraft(JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k])=>!["id","createdAt","updatedAt"].includes(k))),null,2));setError("")}}>Edit</button><button onClick={()=>{const label=String(r.name||r.invoiceNumber||r.circuitId||key);const consequence=key==="organizations"?"This permanently removes the workspace, its users, network inventory, subscriptions, invoices, reservations, orders, evidence, tickets, wallets, ledger entries, and settlements.":["demarcations","odps","ports"].includes(key)?"This may remove dependent inventory and billing data. Active marketplace history can prevent deletion; setting the asset offline is safer.":"Related notes may also be removed. Wallet and settlement history is changed only through audited financial actions.";if(window.confirm(`Delete ${label}?\n\n${consequence}\n\nThis action cannot be undone.`))remove.mutate({entity:entity(key) as never,id:recordId(r)},{onSuccess:()=>void qc.invalidateQueries({queryKey:getGetAdminDataQueryKey()}),onError:e=>setError(errText(e))})}}>Delete</button></div>}</article>)}</div></section>)}</div>}{error&&<Notice bad>{error}</Notice>}
    {editing&&<div className="op-modal-backdrop"><form className="op-modal" onSubmit={save}><header><div><div className="op-kicker">ALL-TENANT EDITOR</div><h2>Edit {editing.entity}</h2></div><button className="icon-close" type="button" onClick={()=>setEditing(null)}><X size={16}/></button></header><p>Record ID and creation timestamp are read-only. Changes affect live tenant data.</p><textarea rows={15} value={draft} onChange={e=>setDraft(e.target.value)}/>{error&&<Notice bad>{error}</Notice>}<footer><button className="op-button secondary" type="button" onClick={()=>setEditing(null)}>Cancel</button><button className="op-button" disabled={update.isPending}>{update.isPending?"Saving…":"Save record"}</button></footer></form></div>}
  </>;
}

