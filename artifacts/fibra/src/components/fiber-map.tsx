import { useEffect, type ReactNode } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";

const INDONESIA_CENTER: [number, number] = [-2.5, 118];
const DEFAULT_PICKER_CENTER: [number, number] = [-6.2, 106.816];

const PALETTE = [
  "map-pin-provider-0",
  "map-pin-provider-1",
  "map-pin-provider-2",
  "map-pin-provider-3",
  "map-pin-provider-4",
  "map-pin-provider-5",
  "map-pin-provider-6",
  "map-pin-provider-7",
];

export function providerColor(name?: string): string {
  if (!name) return PALETTE[1];
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) % PALETTE.length;
  }
  return PALETTE[hash];
}

export type MapPoint = {
  id: string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  providerName?: string;
  availablePorts?: number;
  totalPorts?: number;
  status?: string;
  price?: number | null;
  currency?: string;
};

type FiberMapProps = {
  points: MapPoint[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  renderPopup?: (id: string) => ReactNode;
  colorMode?: "provider" | "availability";
  height?: number | string;
  fit?: boolean;
  className?: string;
  emptyLabel?: string;
};

function availabilityColor(point: MapPoint): string {
  const available = point.availablePorts ?? 0;
  if (available > 3) return "map-availability-high";
  if (available > 0) return "map-availability-medium";
  return "map-availability-low";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function pinIcon(colorClass: string, selected = false): L.DivIcon {
  const size = selected ? 24 : 18;
  return L.divIcon({
    className: `odp-pin-wrap ${colorClass}`,
    html: `<span class="odp-pin${selected ? " odp-pin-selected" : ""}"></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2 - 4],
  });
}

function money(amount: number | null | undefined, currency = "IDR"): string {
  if (amount == null) return "No price";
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

function pointsKey(points: MapPoint[]): string {
  return points.map((point) => `${point.id}:${point.lat}:${point.lng}`).join("|");
}

function FitBounds({ points, fit }: { points: MapPoint[]; fit: boolean }) {
  const map = useMap();
  const key = pointsKey(points);

  useEffect(() => {
    if (!fit) return;
    if (points.length === 0) {
      map.setView(INDONESIA_CENTER, 5);
      return;
    }
    if (points.length === 1) {
      map.setView([points[0]!.lat, points[0]!.lng], 13);
      return;
    }
    map.fitBounds(
      L.latLngBounds(points.map((point): [number, number] => [point.lat, point.lng])),
      { padding: [42, 42], maxZoom: 14 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fit, key]);

  return null;
}

function PanToSelected({
  points,
  selectedId,
}: {
  points: MapPoint[];
  selectedId?: string | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!selectedId) return;
    const point = points.find((candidate) => candidate.id === selectedId);
    if (point) map.panTo([point.lat, point.lng]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, selectedId]);

  return null;
}

export function FiberMap({
  points,
  selectedId,
  onSelect,
  renderPopup,
  colorMode = "provider",
  height = 420,
  fit = true,
  className = "",
  emptyLabel = "No ODP locations to show yet.",
}: FiberMapProps) {
  return (
    <div className={`fiber-map ${className}`} style={{ height }}>
      <MapContainer
        center={INDONESIA_CENTER}
        zoom={5}
        scrollWheelZoom
        style={{ width: "100%", height: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={points} fit={fit} />
        <PanToSelected points={points} selectedId={selectedId} />
        {points.map((point) => (
          <Marker
            key={point.id}
            position={[point.lat, point.lng]}
            icon={pinIcon(
              colorMode === "availability"
                ? availabilityColor(point)
                : providerColor(point.providerName),
              point.id === selectedId,
            )}
            eventHandlers={{ click: () => onSelect?.(point.id) }}
          >
            <Popup maxWidth={340}>
              {renderPopup ? renderPopup(point.id) : (
                <div className="map-popup">
                  <strong>{point.title}</strong>
                  {point.subtitle && <span>{point.subtitle}</span>}
                    {point.providerName && (
                      <span className="map-popup-provider">
                        <i className={providerColor(point.providerName)} />
                        {point.providerName}
                      </span>
                    )}
                  {point.availablePorts != null && (
                    <span>
                      {point.availablePorts} of {point.totalPorts ?? point.availablePorts} ports available
                    </span>
                  )}
                  {point.price != null && (
                    <b>
                      {money(point.price, point.currency)}
                      <small> / month</small>
                    </b>
                  )}
                  {onSelect && (
                    <button type="button" onClick={() => onSelect(point.id)}>
                      Select this ODP
                    </button>
                  )}
                </div>
              )}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      {points.length === 0 && <div className="fiber-map-empty">{emptyLabel}</div>}
    </div>
  );
}

function ClickToPick({ onPick }: { onPick: (point: { lat: number; lng: number }) => void }) {
  useMapEvents({
    click(event) {
      onPick({ lat: event.latlng.lat, lng: event.latlng.lng });
    },
  });
  return null;
}

export type PickedLocation = { lat: number; lng: number };

export function LocationPicker({
  value,
  onChange,
  height = 300,
}: {
  value: PickedLocation | null;
  onChange: (point: PickedLocation) => void;
  height?: number;
}) {
  const center: [number, number] = value ? [value.lat, value.lng] : DEFAULT_PICKER_CENTER;

  return (
    <div className="location-picker">
      <MapContainer
        center={center}
        zoom={value ? 15 : 11}
        scrollWheelZoom
        style={{ width: "100%", height }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClickToPick onPick={onChange} />
        {value && (
          <Marker
            draggable
            position={[value.lat, value.lng]}
            icon={pinIcon("map-pin-provider-0", true)}
            eventHandlers={{
              dragend(event) {
                const latlng = event.target.getLatLng();
                onChange({ lat: latlng.lat, lng: latlng.lng });
              },
            }}
          />
        )}
      </MapContainer>
      <div className="location-readout">
        <span>Click the map or drag the pin to set the ODP location.</span>
        <code>
          {value ? `${value.lat.toFixed(6)}, ${value.lng.toFixed(6)}` : "No location selected"}
        </code>
      </div>
    </div>
  );
}

export function MapLegend({ providers }: { providers: string[] }) {
  const unique = [...new Set(providers.filter(Boolean))];
  if (unique.length === 0) return null;
  return (
    <div className="map-legend">
      {unique.map((provider) => (
        <span key={provider}>
          <i className={providerColor(provider)} />
          {provider}
        </span>
      ))}
    </div>
  );
}

export function CapacityLegend() {
  return (
    <div className="map-legend">
      <span><i className="map-availability-high" />4+ ports free</span>
      <span><i className="map-availability-medium" />1–3 ports free</span>
      <span><i className="map-availability-low" />Full / unavailable</span>
    </div>
  );
}
