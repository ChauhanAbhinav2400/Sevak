CREATE TABLE "Place" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "name" text NOT NULL,
  "hindi" text NOT NULL,
  "aliases" text[] NOT NULL,
  "kind" text NOT NULL,
  "parentId" text,
  "point" jsonb,
  "providerId" text,
  "source" text NOT NULL,
  "verified" boolean NOT NULL DEFAULT false,
  "radiusM" integer,
  "verifiedAt" timestamp(3) with time zone
);
CREATE INDEX "Place_parentId_kind_idx" ON "Place" ("parentId", "kind");

CREATE TABLE "Road" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "owner" text NOT NULL,
  "points" jsonb NOT NULL,
  "geometry" jsonb NOT NULL,
  "meters" double precision NOT NULL,
  "seconds" double precision NOT NULL,
  "corridor" integer NOT NULL,
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);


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


CREATE TABLE road_segment (road text REFERENCES "Road"(id) ON DELETE CASCADE, leg integer NOT NULL, seq integer NOT NULL, geom geometry(LineString,4326) NOT NULL, a double precision NOT NULL, b double precision NOT NULL, ta double precision NOT NULL, tb double precision NOT NULL, PRIMARY KEY (road,leg,seq));
CREATE INDEX road_segment_proximity ON road_segment USING gist ((geom::geography));
