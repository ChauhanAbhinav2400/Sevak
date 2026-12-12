CREATE TABLE "Shop" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "owner" text NOT NULL,
  "name" text NOT NULL,
  "category" text NOT NULL,
  "secondary" text[] NOT NULL,
  "description" text NOT NULL,
  "hub" text NOT NULL,
  "address" text NOT NULL,
  "landmark" text NOT NULL,
  "point" jsonb NOT NULL,
  "phone" text NOT NULL,
  "whatsapp" text,
  "publishContact" boolean NOT NULL DEFAULT false,
  "hours" text NOT NULL,
  "images" text[] NOT NULL,
  "status" text NOT NULL DEFAULT 'SUBMITTED',
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Shop_hub_category_status_idx" ON "Shop" ("hub", "category", "status");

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
