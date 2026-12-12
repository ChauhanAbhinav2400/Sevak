export type Load = {
  seats: number;
  weight: number;
  volume: number;
  parcels: number;
};
export type Segment = Load & { start: number; end: number };
export const slots = ["seats", "weight", "volume", "parcels"] as const;
export function fits(capacity: Load, occupied: Segment[], request: Segment) {
  if (request.start < 0 || request.end > 1 || request.start >= request.end)
    return false;
  const overlapping = occupied.filter(
    (r) => r.start < request.end && r.end > request.start,
  );
  const cuts = new Set([
    request.start,
    ...overlapping.map((r) => Math.max(r.start, request.start)),
  ]);
  for (const at of cuts) {
    const active = overlapping.filter((r) => r.start <= at && at < r.end);
    if (
      slots.some(
        (k) => request[k] + active.reduce((n, r) => n + r[k], 0) > capacity[k],
      )
    )
      return false;
  }
  return true;
}
export function availableSeats(
  capacity: number,
  held: Segment[],
  start: number,
  end: number,
) {
  const overlapping = held.filter(
    (r) => r.start < end && r.end > start && r.seats > 0,
  );
  const cuts = new Set([
    start,
    ...overlapping.map((r) => Math.max(r.start, start)),
  ]);
  let free = capacity;
  for (const at of cuts) {
    const occupied = overlapping.reduce(
      (n, r) => n + (r.start <= at && at < r.end ? r.seats : 0),
      0,
    );
    free = Math.min(free, capacity - occupied);
  }
  return Math.max(0, free);
}
export function parcelFits(box: number[], limit: number[]) {
  const a = [...box].sort((x, y) => x - y),
    b = [...limit].sort((x, y) => x - y);
  return a.length === 3 && b.length === 3 && a.every((n, i) => n <= b[i]);
}
