"use client";

import { useEffect, useRef } from "react";
import type { Map as LeafletMap, CircleMarker, LayerGroup } from "leaflet";
import "leaflet/dist/leaflet.css";
import MapTiles from "./MapTiles";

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
  /** Small dots and tight edges, for a card-sized map. Draws no credit: whoever uses it must show the OpenStreetMap one beside it. */
  mini?: boolean;
  /** Label up to this many of the largest place markers in view, skipping any with no clear space. */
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

/** In order of preference: level with the dot, then a step up or down from it, then above or below. */
const SIDES = ["right", "left", "right-up", "left-up", "right-down", "left-down", "top", "bottom"] as const;
type Side = (typeof SIDES)[number];
type Box = [x0: number, y0: number, x1: number, y1: number];

const overlaps = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const placeRadius = (count: number) => Math.max(4, Math.min(16, 3 + Math.sqrt(count) * 0.9));
const LABEL_H = 18, LABEL_GAP = 4, LABEL_STEP = 14;

/** How a label is attached to a dot of radius r: Leaflet's direction, and how far it moves from the dot's centre. */
function labelSpot(side: Side, r: number) {
  const [dir, step] = side.split("-") as ["right" | "left" | "top" | "bottom", "up" | "down" | undefined];
  const d = r + LABEL_GAP;
  if (dir === "top" || dir === "bottom") return { dir, dx: 0, dy: dir === "top" ? -d : d };
  return { dir, dx: dir === "left" ? -d : d, dy: step === "up" ? -LABEL_STEP : step === "down" ? LABEL_STEP : 0 };
}

function labelBox(side: Side, x: number, y: number, r: number, w: number): Box {
  const { dir, dx, dy } = labelSpot(side, r);
  const x0 = x + dx - (dir === "right" ? 0 : dir === "left" ? w : w / 2);
  const y0 = y + dy - (dir === "bottom" ? 0 : dir === "top" ? LABEL_H : LABEL_H / 2);
  return [x0, y0, x0 + w, y0 + LABEL_H];
}
export default function PaMap({ pins, selectedId, onSelect, bounds, center, zoom, still, mini, labels = 0, zoomPosition = "topleft", className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const markers = useRef(new Map<string, CircleMarker>());
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const fitted = useRef(false);
  const labelSides = useRef(new Map<string, Side>());
  const relabel = useRef<(() => void) | null>(null);

  // Map and tiles, once.
  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box.current) return;
      const map = L.map(box.current, {
        zoomControl: false,
        attributionControl: !mini,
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
      map.attributionControl?.setPrefix(false);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: 'Map © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        maxZoom: 19,
        className: "pa-tiles",
      }).addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      if (center) map.setView(center, zoom ?? 16);
      else map.setView([-41, 173.5], 5);
      map.on("moveend resize", () => relabel.current?.());
      document.fonts?.ready.then(() => relabel.current?.());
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
      labelSides.current.clear();
      relabel.current = null;
      fitted.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function styleFor(p: PaMapPin, selected: boolean) {
    if (p.count != null) {
      return { radius: placeRadius(p.count), color: "#fff", weight: 1.5, fillColor: INK, fillOpacity: 0.85 };
    }
    if (mini) return { radius: 2.5, color: p.gone ? "#78716C" : "#fff", weight: 1, fillColor: p.gone ? "#fff" : INK, fillOpacity: 1 };
    if (selected) return { radius: 8, color: "#fff", weight: 3, fillColor: p.gone ? "#fff" : BRAND, fillOpacity: 1 };
    return p.gone
      ? { radius: 4, color: "#78716C", weight: 1.5, fillColor: "#fff", fillOpacity: 1 }
      : { radius: 4, color: "#fff", weight: 1.5, fillColor: INK, fillOpacity: 0.9 };
  }

  /**
   * Label the largest places in view, biggest first. Each label takes the side that covers the fewest dots,
   * and a place with no clear side goes without until there is room (its name still shows on hover).
   */
  function layoutLabels() {
    const map = mapRef.current;
    const ctx = document.createElement("canvas").getContext("2d");
    if (!map || !labels || !ctx) return;
    const el = map.getContainer();
    ctx.font = `12px ${getComputedStyle(el).fontFamily}`;
    const size = map.getSize();
    const dots = pins
      .filter((p) => p.count != null && p.label)
      .map((p) => ({ p, r: placeRadius(p.count!), at: map.latLngToContainerPoint([p.lat, p.lng]) }))
      .filter(({ at }) => at.x >= 0 && at.y >= 0 && at.x <= size.x && at.y <= size.y)
      .sort((a, b) => b.p.count! - a.p.count!);
    // Labels also keep clear of the zoom buttons and the map credit.
    const origin = el.getBoundingClientRect();
    const taken: Box[] = [...el.querySelectorAll(".leaflet-control")].map((c) => {
      const b = c.getBoundingClientRect();
      return [b.left - origin.left, b.top - origin.top, b.right - origin.left, b.bottom - origin.top];
    });
    const biggest = dots.slice(0, labels);
    const next = new Map<string, Side>();
    for (const { p, r, at } of biggest) {
      const w = ctx.measureText(`${p.label} ${p.count!.toLocaleString("en-NZ")}`).width + 12;
      let best: { side: Side; box: Box; cost: number } | null = null;
      for (const side of SIDES) {
        const b = labelBox(side, at.x, at.y, r, w);
        if (b[0] < 0 || b[1] < 0 || b[2] > size.x || b[3] > size.y) continue;
        if (taken.some((t) => overlaps(b, [t[0] - 2, t[1] - 2, t[2] + 2, t[3] + 2]))) continue;
        // Never over the middle of another labelled place, or the name reads as belonging to it.
        if (biggest.some((o) => o.p !== p && overlaps(b, [o.at.x - o.r / 2, o.at.y - o.r / 2, o.at.x + o.r / 2, o.at.y + o.r / 2]))) continue;
        // Covering a big dot costs more than a small one; staying put wins a tie, so labels don't jump about on a drag.
        let cost = labelSides.current.get(p.id) === side ? -0.5 : 0;
        for (const o of dots) if (o.p !== p && overlaps(b, [o.at.x - o.r, o.at.y - o.r, o.at.x + o.r, o.at.y + o.r])) cost += o.r / 4;
        if (!best || cost < best.cost) best = { side, box: b, cost };
      }
      if (!best) continue;
      taken.push(best.box);
      next.set(p.id, best.side);
    }
    for (const { p, r } of pins.filter((x) => x.count != null && x.label).map((x) => ({ p: x, r: placeRadius(x.count!) }))) {
      const side = next.get(p.id), m = markers.current.get(p.id);
      if (!m || side === labelSides.current.get(p.id)) continue;
      m.unbindTooltip();
      if (!side) { m.bindTooltip(p.label!, { direction: "top", className: "pa-label" }); continue; }
      // Leaflet's stylesheet already moves it 6px in its direction.
      const { dir, dx, dy } = labelSpot(side, r);
      m.bindTooltip(`${p.label} <span class="pa-n">${p.count!.toLocaleString("en-NZ")}</span>`, {
        permanent: true, direction: dir, className: "pa-label",
        offset: [dx - 6 * Math.sign(dx), dx ? dy : dy - 6 * Math.sign(dy)],
      });
    }
    labelSides.current = next;
  }

  function draw(L: typeof import("leaflet")) {
    const map = mapRef.current, layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    markers.current.clear();
    labelSides.current.clear();
    relabel.current = layoutLabels;
    for (const p of pins) {
      const m = L.circleMarker([p.lat, p.lng], { ...styleFor(p, p.id === selectedId), interactive: !still, bubblingMouseEvents: false });
      if (!still) m.on("click", () => onSelectRef.current?.(p.id));
      if (p.label) m.bindTooltip(p.label, { direction: "top", className: "pa-label" });
      m.addTo(layer);
      markers.current.set(p.id, m);
    }
    markers.current.get(selectedId ?? "")?.bringToFront();
    if (!fitted.current && !center) {
      const b = bounds ?? coreBounds(pins);
      if (b) map.fitBounds(b, { padding: mini ? [8, 8] : [24, 24], animate: false, maxZoom: 16 });
      fitted.current = true;
    }
    layoutLabels();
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
      <MapTiles />
      <style>{`.leaflet-container{font-family:inherit;background:#F2F1EF}
.pa-label{background:rgba(255,255,255,.9);border:0;box-shadow:none;border-radius:0;padding:1px 5px;font-size:12px;line-height:16px;color:#0a0a0a;transition:none!important}
.pa-label::before{display:none}
.pa-label .pa-n{color:#78716C}
.leaflet-control-attribution{font-size:11px;background:rgba(255,255,255,.8)!important}
.leaflet-bar a{border-radius:0!important;color:#44403C}`}</style>
      <div ref={box} className={className} />
    </>
  );
}
