"use client";
import { useEffect, useRef } from "react";
import { Map as MlMap, Marker, NavigationControl, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

setWorkerUrl("/maplibre-gl-worker.mjs");

// [ASSUMPTION A5] OpenStreetMap tiles while developing; replace with a tile provider before launch.
const STYLE = {
  version: 8 as const,
  sources: { osm: { type: "raster" as const, tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, attribution: "© OpenStreetMap contributors" } },
  layers: [{ id: "osm", type: "raster" as const, source: "osm" }],
};
const INDIA: [number, number] = [78.9, 22.6];

/** Click or drag to place the property pin. `centre` moves the view (e.g. when a city is chosen); a new `value` moves the pin. */
export function MapPin({ value, centre, onChange, readOnly, className }: {
  value?: { lat: number; lng: number }; centre?: { lat: number; lng: number } | null; onChange?: (v: { lat: number; lng: number }) => void; readOnly?: boolean; className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const cb = useRef(onChange);
  cb.current = onChange;

  useEffect(() => {
    const m = new MlMap({
      container: box.current!, style: STYLE, attributionControl: { compact: true },
      center: value ? [value.lng, value.lat] : centre ? [centre.lng, centre.lat] : INDIA,
      zoom: value ? 15 : centre ? 11 : 3.6, cooperativeGestures: readOnly,
    });
    m.addControl(new NavigationControl({ showCompass: false }), "top-right");
    if (!readOnly) m.on("click", (e) => place(e.lngLat.lat, e.lngLat.lng, true));
    map.current = m;
    if (value) place(value.lat, value.lng, false);
    return () => { m.remove(); map.current = null; marker.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function place(lat: number, lng: number, notify: boolean) {
    const m = map.current!;
    if (!marker.current) {
      const el = document.createElement("div");
      el.innerHTML = `<svg width="38" height="48" viewBox="0 0 38 48"><path d="M19 47s16-15.6 16-28A16 16 0 0 0 3 19c0 12.4 16 28 16 28Z" fill="#185e56" stroke="#fff" stroke-width="3"/><circle cx="19" cy="19" r="6" fill="#e0c08f"/></svg>`;
      el.style.filter = "drop-shadow(0 6px 8px rgb(0 0 0 / .25))";
      marker.current = new Marker({ element: el, anchor: "bottom", draggable: !readOnly }).setLngLat([lng, lat]).addTo(m);
      marker.current.on("dragend", () => { const p = marker.current!.getLngLat(); cb.current?.({ lat: round(p.lat), lng: round(p.lng) }); });
    } else marker.current.setLngLat([lng, lat]);
    if (notify) cb.current?.({ lat: round(lat), lng: round(lng) });
  }

  // LST-018: a pin set from outside (address lookup) moves the marker and the view.
  useEffect(() => {
    if (!map.current || !value) return;
    const at = marker.current?.getLngLat();
    if (at && round(at.lat) === value.lat && round(at.lng) === value.lng) return;
    place(value.lat, value.lng, false);
    map.current.flyTo({ center: [value.lng, value.lat], zoom: Math.max(map.current.getZoom(), 15), duration: 900 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.lat, value?.lng]);

  useEffect(() => {
    if (!map.current || !centre) return;
    if (!value) map.current.flyTo({ center: [centre.lng, centre.lat], zoom: 11.5, duration: 900 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centre?.lat, centre?.lng]);

  return <div ref={box} className={className ?? "h-80 w-full overflow-hidden rounded-2xl ring-1 ring-line"} />;
}
const round = (n: number) => Math.round(n * 1e6) / 1e6;
