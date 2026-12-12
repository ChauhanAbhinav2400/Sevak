CREATE TABLE "Vehicle" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "owner" text NOT NULL,
  "category" text NOT NULL,
  "registration" text NOT NULL,
  "seats" integer NOT NULL,
  "weight" integer NOT NULL,
  "volume" integer NOT NULL,
  "parcels" integer NOT NULL,
  "dimensions" jsonb NOT NULL,
  "documents" text[] NOT NULL,
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE "Trip" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "driver" text NOT NULL,
  "vehicleId" text NOT NULL,
  "routeId" text NOT NULL UNIQUE,
  "stops" jsonb NOT NULL,
  "depart" timestamp(3) with time zone NOT NULL,
  "seats" integer NOT NULL,
  "weight" integer NOT NULL,
  "volume" integer NOT NULL,
  "parcels" integer NOT NULL,
  "fare" integer NOT NULL,
  "parcelFee" integer NOT NULL,
  "maxDetour" integer NOT NULL,
  "progress" double precision NOT NULL DEFAULT 0,
  "state" text NOT NULL DEFAULT 'PUBLISHED',
  "recurrence" text,
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Trip_state_depart_idx" ON "Trip" ("state", "depart");

CREATE TABLE "Reservation" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "tripId" text NOT NULL,
  "actor" text NOT NULL,
  "requestKey" text NOT NULL UNIQUE,
  "kind" text NOT NULL,
  "start" double precision NOT NULL,
  "end" double precision NOT NULL,
  "seats" integer NOT NULL DEFAULT 0,
  "weight" integer NOT NULL DEFAULT 0,
  "volume" integer NOT NULL DEFAULT 0,
  "parcels" integer NOT NULL DEFAULT 0,
  "state" text NOT NULL,
  "expires" timestamp(3) with time zone,
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Reservation_tripId_state_idx" ON "Reservation" ("tripId", "state");

CREATE TABLE "Outbox" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "kind" text NOT NULL,
  "entity" text NOT NULL,
  "correlation" text NOT NULL,
  "payload" jsonb NOT NULL,
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sent" timestamp(3) with time zone
);
CREATE INDEX "Outbox_sent_createdAt_idx" ON "Outbox" ("sent", "createdAt");

CREATE TABLE "Processed" (
  "id" text NOT NULL PRIMARY KEY,
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE "Trip" ADD FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"(id);
ALTER TABLE "Reservation" ADD FOREIGN KEY ("tripId") REFERENCES "Trip"(id), ADD CHECK (start >= 0 AND "end" <= 1 AND start < "end");
