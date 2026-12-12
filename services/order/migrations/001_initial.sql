CREATE TABLE "Purchase" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "buyer" text NOT NULL,
  "seller" text NOT NULL,
  "shopId" text NOT NULL,
  "pickup" jsonb NOT NULL,
  "destination" jsonb NOT NULL,
  "notes" text NOT NULL DEFAULT '',
  "photoIds" text[] NOT NULL,
  "state" text NOT NULL DEFAULT 'REQUESTED',
  "revision" integer NOT NULL DEFAULT 0,
  "acceptedRevision" integer,
  "prepaid" boolean NOT NULL DEFAULT false,
  "acknowledged" boolean NOT NULL DEFAULT false,
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Purchase_buyer_createdAt_idx" ON "Purchase" ("buyer", "createdAt");
CREATE INDEX "Purchase_seller_createdAt_idx" ON "Purchase" ("seller", "createdAt");

CREATE TABLE "PurchaseItem" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "orderId" text NOT NULL,
  "description" text NOT NULL,
  "quantity" integer NOT NULL,
  "unit" text NOT NULL
);


CREATE TABLE "Quote" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "orderId" text NOT NULL,
  "revision" integer NOT NULL,
  "lines" jsonb NOT NULL,
  "total" integer NOT NULL,
  "prepaid" boolean NOT NULL,
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "Quote_orderId_revision_idx" ON "Quote" ("orderId", "revision");

CREATE TABLE "StateChange" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "orderId" text NOT NULL,
  "actor" text NOT NULL,
  "previous" text NOT NULL,
  "next" text NOT NULL,
  "reason" text NOT NULL,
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


ALTER TABLE "PurchaseItem" ADD FOREIGN KEY ("orderId") REFERENCES "Purchase"(id) ON DELETE CASCADE;
ALTER TABLE "Quote" ADD FOREIGN KEY ("orderId") REFERENCES "Purchase"(id) ON DELETE CASCADE;
ALTER TABLE "StateChange" ADD FOREIGN KEY ("orderId") REFERENCES "Purchase"(id) ON DELETE CASCADE;
