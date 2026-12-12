CREATE TABLE "Notice" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "uid" text NOT NULL,
  "kind" text NOT NULL,
  "entity" text NOT NULL,
  "read" boolean NOT NULL DEFAULT false,
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Notice_uid_createdAt_idx" ON "Notice" ("uid", "createdAt");

CREATE TABLE "Device" (
  "token" text NOT NULL PRIMARY KEY,
  "uid" text NOT NULL,
  "language" text NOT NULL,
  "enabled" boolean NOT NULL DEFAULT true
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
