-- A verified road geometry can back multiple independent departures.
ALTER TABLE "Trip" DROP CONSTRAINT "Trip_routeId_key";
CREATE INDEX "Trip_routeId_idx" ON "Trip" ("routeId");
CREATE UNIQUE INDEX "Trip_vehicleId_depart_active" ON "Trip" ("vehicleId","depart") WHERE "state" <> 'CANCELLED';
CREATE TABLE "RouteTemplate" (
  "tripId" text PRIMARY KEY REFERENCES "Trip" ("id"),
  "driver" text NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "RouteTemplate_driver_idx" ON "RouteTemplate" ("driver","createdAt");
