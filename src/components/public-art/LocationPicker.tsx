"use client";

import { useEffect, useRef } from "react";
import type { Map as LeafletMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";

interface Props {
  value: { lat: number; lng: number } | null;
  onChange: (p: { lat: number; lng: number }) => void;
  /** Where to look before a pin is placed. */
  start: { lat: number; lng: number; zoom: number };
  className?: string;
}

const PIN = `<svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true"><path d="M15 39C15 39 2 23 2 14a13 13 0 0 1 26 0c0 9-13 25-13 25z" fill="#1C5B58" stroke="#fff" stroke-width="2"/><circle cx="15" cy="14" r="4.5" fill="#fff"/></svg>`;

/** Tap the map to drop the pin; drag it to adjust. */
export default function LocationPicker({ value, onChange, start, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const LRef = useRef<typeof import("leaflet") | null>(null);

  function place(L: typeof import("leaflet"), p: { lat: number; lng: number }) {
    const map = mapRef.current;
    if (!map) return;
    if (!markerRef.current) {
      markerRef.current = L.marker([p.lat, p.lng], {
        draggable: true,
        keyboard: true,
        title: "Location of the work",
        icon: L.divIcon({ html: PIN, className: "", iconSize: [30, 40], iconAnchor: [15, 39] }),
      }).addTo(map);
      markerRef.current.on("dragend", () => {
        const ll = markerRef.current!.getLatLng();
        onChangeRef.current({ lat: ll.lat, lng: ll.lng });
      });
    } else {
      markerRef.current.setLatLng([p.lat, p.lng]);
    }
  }

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    (async () => {
      const L = (await import("leaflet")).default;
      LRef.current = L;
      if (cancelled || !box.current) return;
      const map = L.map(box.current, { scrollWheelZoom: false });
      mapRef.current = map;
      map.attributionControl.setPrefix(false);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: 'Map © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        maxZoom: 19,
        className: "pa-tiles",
      }).addTo(map);
      map.setView(value ? [value.lat, value.lng] : [start.lat, start.lng], value ? 17 : start.zoom);
      if (value) place(L, value);
      map.on("click", (e) => {
        place(L, e.latlng);
        onChangeRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
      });
      observer = new ResizeObserver(() => map.invalidateSize());
      observer.observe(box.current);
    })();
    return () => {
      cancelled = true;
      observer?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow changes made outside the map ("Use my location").
  useEffect(() => {
    const L = LRef.current, map = mapRef.current;
    if (!L || !map || !value) return;
    place(L, value);
    if (!map.getBounds().contains([value.lat, value.lng])) map.setView([value.lat, value.lng], 17);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.lat, value?.lng]);

  return (
    <>
      <style>{`.pa-tiles{filter:grayscale(1) contrast(.88) brightness(1.07)}.leaflet-container{font-family:inherit;background:#F2F1EF;cursor:crosshair}.leaflet-bar a{border-radius:0!important}`}</style>
      <div ref={box} className={className} />
    </>
  );
}
