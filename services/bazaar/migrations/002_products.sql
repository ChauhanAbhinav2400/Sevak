CREATE TABLE "Product" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "shopId" text NOT NULL REFERENCES "Shop"("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "description" text NOT NULL DEFAULT '',
  "pricePaise" integer CHECK ("pricePaise" IS NULL OR "pricePaise" >= 0),
  "unit" text NOT NULL DEFAULT '',
  "imageId" text NOT NULL,
  "active" boolean NOT NULL DEFAULT true,
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Product_shopId_active_createdAt_idx" ON "Product" ("shopId", "active", "createdAt");
