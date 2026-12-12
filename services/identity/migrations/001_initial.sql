CREATE TABLE "Profile" (
  "uid" text NOT NULL PRIMARY KEY,
  "phone" text NOT NULL UNIQUE,
  "name" text NOT NULL,
  "village" text NOT NULL,
  "language" text NOT NULL DEFAULT 'hi',
  "active" boolean NOT NULL DEFAULT true,
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE "Credential" (
  "uid" text NOT NULL PRIMARY KEY,
  "hash" text NOT NULL,
  "lastResetAt" integer NOT NULL DEFAULT 0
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


ALTER TABLE "Credential" ADD FOREIGN KEY ("uid") REFERENCES "Profile"(uid) DEFERRABLE INITIALLY DEFERRED;
