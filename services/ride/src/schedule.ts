export function departures(start: Date, frequency: "DAILY" | "WEEKLY" | null) {
  // India has one fixed UTC offset. Keep the same local departure time on each day.
  const count = frequency === "DAILY" ? 7 : frequency === "WEEKLY" ? 4 : 1;
  const interval = frequency === "WEEKLY" ? 7 : 1;
  return Array.from(
    { length: count },
    (_, i) => new Date(start.getTime() + i * interval * 86400000),
  );
}
