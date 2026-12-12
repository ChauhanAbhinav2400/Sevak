import { ServiceUnavailableException } from "@nestjs/common";
import fixture from "../../../infrastructure/demo/market-road.json";
export function demoLookup(path: string, parameters: Record<string, string>) {
  if (
    process.env.SEVAK_DEMO_MODE !== "true" ||
    !process.env.FIREBASE_PROJECT_ID?.startsWith("demo-")
  )
    throw new Error("Demo routing requires an isolated demo project");
  if (path.startsWith("geocode/")) {
    const term = (parameters.text || "").toLowerCase();
    let rows = fixture.stops.filter(
      (s) =>
        path.endsWith("/reverse") ||
        (s.name.toLowerCase() + " " + s.hindi).includes(term),
    );
    if (path.endsWith("/reverse")) {
      rows = rows
        .map((stop) => ({ stop, meters: distance(stop.point, parameters) }))
        .filter(({ meters }) => meters <= 2000)
        .sort((a, b) => a.meters - b.meters)
        .slice(0, 1)
        .map(({ stop }) => stop);
    }
    return {
      features: rows.map((s) => ({
        properties: { formatted: s.name, place_id: "demo-" + s.name },
        // Reverse lookup is just a display label; retain the requested GPS point.
        geometry: {
          type: "Point",
          coordinates: path.endsWith("/reverse")
            ? [Number(parameters.lon), Number(parameters.lat)]
            : s.point,
        },
      })),
    };
  }
  const indices = parameters.waypoints.split("|").map((p) => {
    const [y, x] = p.split(",").map(Number);
    return fixture.stops.findIndex((s) => s.point[0] === x && s.point[1] === y);
  });
  if (indices.some((n, i) => n < 0 || (i > 0 && n <= indices[i - 1])))
    throw new ServiceUnavailableException("demo_route_unavailable");
  const legs = indices.slice(1).map((end, i) => {
    const rows = fixture.legs.slice(indices[i], end);
    return {
      distance: rows.reduce((a, b) => a + b.distance, 0),
      time: rows.reduce((a, b) => a + b.time, 0),
      coordinates: rows.flatMap((r) => r.coordinates),
    };
  });
  return {
    features: [
      {
        geometry: {
          type: "MultiLineString",
          coordinates: legs.map((l) => l.coordinates),
        },
        properties: {
          distance: legs.reduce((a, l) => a + l.distance, 0),
          time: legs.reduce((a, l) => a + l.time, 0),
          legs,
        },
      },
    ],
  };
}
function distance(point: number[], p: Record<string, string>) {
  const radians = (value: number) => (value * Math.PI) / 180;
  const lat1 = radians(point[1]);
  const lat2 = radians(Number(p.lat));
  const dLat = lat2 - lat1;
  const dLon = radians(Number(p.lon) - point[0]);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, a)));
}
