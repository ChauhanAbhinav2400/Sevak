"use client";
import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useText, type Place } from "../lib/client";
export function LocationPin({
  value,
  onChange,
}: {
  value: Place;
  onChange: (p: Place) => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    t = useText();
  const key = process.env.NEXT_PUBLIC_GEOAPIFY_MAP_KEY;
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    if (!ref.current || !key) return;
    const map = new maplibregl.Map({
      container: ref.current,
      center: value.point,
      zoom: 16,
      style:
        "https://maps.geoapify.com/v1/styles/osm-bright/style.json?apiKey=" +
        encodeURIComponent(key),
      attributionControl: { compact: true },
    });
    const marker = new maplibregl.Marker({ color: "#185137", draggable: true })
      .setLngLat(value.point)
      .addTo(map);
    const place = (p: maplibregl.LngLat) => {
      marker.setLngLat(p);
      cb.current({ ...value, point: [p.lng, p.lat] });
    };
    marker.on("dragend", () => place(marker.getLngLat()));
    map.on("click", (e) => place(e.lngLat));
    return () => map.remove();
  }, [value, key]);
  return key ? (
    <>
      <p>
        {t(
          "Drag the pin to the entrance or tap on the map.",
          "दुकान के प्रवेश पर पिन खींचें या नक्शे पर टैप करें।",
        )}
      </p>
      <div ref={ref} className="map" />
    </>
  ) : null;
}
export default function RoadMap({
  geometry,
}: {
  geometry:
    | { type: "LineString"; coordinates: number[][] }
    | { type: "MultiLineString"; coordinates: number[][][] };
}) {
  const ref = useRef<HTMLDivElement>(null),
    key = process.env.NEXT_PUBLIC_GEOAPIFY_MAP_KEY;
  useEffect(() => {
    if (!ref.current) return;
    const map = new maplibregl.Map({
      container: ref.current,
      style: key
        ? "https://maps.geoapify.com/v1/styles/osm-bright/style.json?apiKey=" +
          encodeURIComponent(key)
        : {
            version: 8,
            sources: {},
            layers: [
              {
                id: "paper",
                type: "background",
                paint: { "background-color": "#eef2e5" },
              },
            ],
          },
      attributionControl: { compact: true },
    });
    map.on("load", () => {
      map.addSource("road", {
        type: "geojson",
        data: { type: "Feature", properties: {}, geometry },
      });
      map.addLayer({
        id: "route",
        type: "line",
        source: "road",
        paint: { "line-color": "#164a37", "line-width": 5 },
      });
      const bounds = new maplibregl.LngLatBounds();
      for (const p of geometry.type === "LineString"
        ? geometry.coordinates
        : geometry.coordinates.flat())
        bounds.extend([p[0], p[1]]);
      map.fitBounds(bounds, { padding: 38, duration: 0 });
      const legs =
        geometry.type === "LineString"
          ? [geometry.coordinates]
          : geometry.coordinates;
      const stops = [legs[0][0], ...legs.map((leg) => leg.at(-1)!)];
      for (const [i, p] of stops.entries())
        new maplibregl.Marker({
          color:
            i === 0
              ? "#16804c"
              : i === stops.length - 1
                ? "#b54c1b"
                : "#926a18",
          scale: 0.75,
        })
          .setLngLat([p[0], p[1]])
          .addTo(map);
    });
    return () => map.remove();
  }, [geometry, key]);
  const t = useText();
  return (
    <>
      <div className="map" ref={ref} />
      {!key && (
        <small>
          {t("Route outline", "मार्ग रेखा")} ·{" "}
          <a href="https://www.openstreetmap.org/copyright">
            © OpenStreetMap contributors
          </a>
        </small>
      )}
    </>
  );
}
