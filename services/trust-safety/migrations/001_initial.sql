CREATE TABLE "Decision" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "kind" text NOT NULL,
  "subject" text NOT NULL,
  "actor" text NOT NULL,
  "state" text NOT NULL,
  "reason" text NOT NULL,
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Decision_kind_subject_createdAt_idx" ON "Decision" ("kind", "subject", "createdAt");

CREATE TABLE "Report" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "author" text NOT NULL,
  "subject" text NOT NULL,
  "kind" text NOT NULL,
  "details" text NOT NULL,
  "state" text NOT NULL DEFAULT 'OPEN',
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE "Review" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "author" text NOT NULL,
  "orderId" text NOT NULL UNIQUE,
  "shopId" text NOT NULL,
  "stars" integer NOT NULL,
  "comment" text NOT NULL,
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE "Attachment" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "owner" text NOT NULL,
  "purpose" text NOT NULL,
  "key" text NOT NULL UNIQUE,
  "mime" text NOT NULL,
  "size" integer NOT NULL,
  "state" text NOT NULL DEFAULT 'PENDING',
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Attachment_owner_createdAt_idx" ON "Attachment" ("owner", "createdAt");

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
