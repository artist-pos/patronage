"use client";

import { useEffect, useRef } from "react";
import type { Map as LeafletMap, CircleMarker, LayerGroup } from "leaflet";
import "leaflet/dist/leaflet.css";

export interface PaMapPin {
  id: string;
  lat: number;
  lng: number;
  /** Hollow dot: the work can't be seen where it was. */
  gone?: boolean;
  /** Place markers on a country map: sized by count, labelled, link on click. */
  count?: number;
  label?: string;
}

interface Props {
  pins: PaMapPin[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Fit to these bounds on first draw: [[south, west], [north, east]]. Defaults to the pins. */
  bounds?: [[number, number], [number, number]];
  center?: [number, number];
  zoom?: number;
  /** A still map (work page hero): no dragging, zooming or clicks. */
  still?: boolean;
  /** Small dots and tight edges, for a card-sized map. */
  mini?: boolean;
  /** Permanent labels on the largest place markers. */
  labels?: number;
  /** Where the zoom buttons sit; top right when a panel covers the top left. */
  zoomPosition?: "topleft" | "topright" | "bottomright";
  className?: string;
}

const INK = "#0a0a0a";
const BRAND = "#1C5B58";

/** Fit to the middle 96% of points, so one stray record doesn't zoom a city out to the whole region. */
function coreBounds(pins: PaMapPin[]): [[number, number], [number, number]] | null {
  if (!pins.length) return null;
  const lats = pins.map((p) => p.lat).sort((a, b) => a - b);
  const lngs = pins.map((p) => p.lng).sort((a, b) => a - b);
  const q = (xs: number[], f: number) => xs[Math.min(xs.length - 1, Math.max(0, Math.floor(f * (xs.length - 1))))];
  const lo = pins.length > 50 ? 0.02 : 0, hi = pins.length > 50 ? 0.98 : 1;
  return [[q(lats, lo), q(lngs, lo)], [q(lats, hi), q(lngs, hi)]];
}

export default function PaMap({ pins, selectedId, onSelect, bounds, center, zoom, still, mini, labels = 0, zoomPosition = "topleft", className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const markers = useRef(new Map<string, CircleMarker>());
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const fitted = useRef(false);

  // Map and tiles, once.
  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box.current) return;
      const map = L.map(box.current, {
        zoomControl: false,
        attributionControl: true,
        dragging: !still,
        scrollWheelZoom: false,
        doubleClickZoom: !still,
        boxZoom: !still,
        keyboard: !still,
        touchZoom: !still,
        preferCanvas: true,
      });
      mapRef.current = map;
      if (!still) L.control.zoom({ position: zoomPosition }).addTo(map);
      map.attributionControl.setPrefix(false);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: `${mini ? "" : "Map "}© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>`,
        maxZoom: 19,
        className: "pa-tiles",
      }).addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      if (center) map.setView(center, zoom ?? 16);
      else map.setView([-41, 173.5], 5);
      observer = new ResizeObserver(() => map.invalidateSize());
      observer.observe(box.current);
      // Scroll-wheel zoom only once the map has been clicked, so the page still scrolls past it.
      if (!still) map.once("click", () => map.scrollWheelZoom.enable());
      draw(L);
    })();
    return () => {
      cancelled = true;
      observer?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
      markers.current.clear();
      fitted.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function styleFor(p: PaMapPin, selected: boolean) {
    if (p.count != null) {
      const r = Math.max(4, Math.min(16, 3 + Math.sqrt(p.count) * 0.9));
      return { radius: r, color: "#fff", weight: 1.5, fillColor: INK, fillOpacity: 0.85 };
    }
    if (mini) return { radius: 2.5, color: p.gone ? "#78716C" : "#fff", weight: 1, fillColor: p.gone ? "#fff" : INK, fillOpacity: 1 };
    if (selected) return { radius: 8, color: "#fff", weight: 3, fillColor: p.gone ? "#fff" : BRAND, fillOpacity: 1 };
    return p.gone
      ? { radius: 4, color: "#78716C", weight: 1.5, fillColor: "#fff", fillOpacity: 1 }
      : { radius: 4, color: "#fff", weight: 1.5, fillColor: INK, fillOpacity: 0.9 };
  }

  function draw(L: typeof import("leaflet")) {
    const map = mapRef.current, layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    markers.current.clear();
    const labelled = new Set(
      [...pins].filter((p) => p.count != null).sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).slice(0, labels).map((p) => p.id),
    );
    for (const p of pins) {
      const m = L.circleMarker([p.lat, p.lng], { ...styleFor(p, p.id === selectedId), interactive: !still, bubblingMouseEvents: false });
      if (!still) m.on("click", () => onSelectRef.current?.(p.id));
      if (p.label) {
        if (labelled.has(p.id)) m.bindTooltip(`${p.label} <span class="pa-n">${p.count?.toLocaleString("en-NZ") ?? ""}</span>`, { permanent: true, direction: "right", className: "pa-label", offset: [6, 0] });
        else m.bindTooltip(p.label, { direction: "top", className: "pa-label" });
      }
      m.addTo(layer);
      markers.current.set(p.id, m);
    }
    markers.current.get(selectedId ?? "")?.bringToFront();
    if (!fitted.current && !center) {
      const b = bounds ?? coreBounds(pins);
      if (b) map.fitBounds(b, { padding: mini ? [8, 8] : [24, 24], animate: false, maxZoom: 16 });
      fitted.current = true;
    }
  }

  // Redraw when the pins change (search and filters).
  useEffect(() => {
    if (!mapRef.current) return;
    import("leaflet").then((m) => draw(m.default));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pins]);

  // Restyle the selection, and bring it into view.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    for (const [id, m] of markers.current) {
      const p = pins.find((x) => x.id === id);
      if (p) m.setStyle(styleFor(p, id === selectedId));
    }
    const sel = selectedId ? markers.current.get(selectedId) : null;
    if (sel) {
      sel.bringToFront();
      if (!map.getBounds().pad(-0.15).contains(sel.getLatLng())) map.panTo(sel.getLatLng());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  return (
    <>
      <style>{`.pa-tiles{filter:grayscale(1) contrast(.5) brightness(1.22)}
.leaflet-container{font-family:inherit;background:#F2F1EF}
.pa-label{background:rgba(255,255,255,.9);border:0;box-shadow:none;border-radius:0;padding:1px 5px;font-size:12px;line-height:16px;color:#0a0a0a}
.pa-label::before{display:none}
.pa-label .pa-n{color:#78716C}
.leaflet-control-attribution{font-size:11px;background:rgba(255,255,255,.8)!important}
.pa-mini .leaflet-control-attribution{font-size:10px;line-height:14px;padding:0 4px;white-space:nowrap}
.leaflet-bar a{border-radius:0!important;color:#44403C}`}</style>
      <div ref={box} className={`${mini ? "pa-mini " : ""}${className ?? ""}`} />
    </>
  );
}
