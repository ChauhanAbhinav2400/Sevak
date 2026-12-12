CREATE TABLE "Parcel" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "orderId" text UNIQUE,
  "sender" text NOT NULL,
  "handover" text NOT NULL,
  "receiver" text NOT NULL,
  "pickup" jsonb NOT NULL,
  "destination" jsonb NOT NULL,
  "description" text NOT NULL,
  "category" text NOT NULL,
  "weight" integer NOT NULL,
  "volume" integer NOT NULL,
  "dimensions" jsonb NOT NULL,
  "ready" timestamp(3) with time zone NOT NULL,
  "deadline" timestamp(3) with time zone,
  "fee" integer NOT NULL,
  "state" text NOT NULL DEFAULT 'MATCHING',
  "assignmentId" text,
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Parcel_sender_state_idx" ON "Parcel" ("sender", "state");

CREATE TABLE "Offer" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "parcelId" text NOT NULL,
  "driver" text NOT NULL,
  "tripId" text NOT NULL,
  "fee" integer NOT NULL,
  "match" jsonb NOT NULL
);
CREATE UNIQUE INDEX "Offer_parcelId_tripId_idx" ON "Offer" ("parcelId", "tripId");

CREATE TABLE "Assignment" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "parcelId" text NOT NULL,
  "offerId" text NOT NULL,
  "driver" text NOT NULL,
  "tripId" text NOT NULL,
  "reservationId" text,
  "state" text NOT NULL,
  "createdAt" timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE "Code" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "assignmentId" text NOT NULL,
  "purpose" text NOT NULL,
  "digest" text NOT NULL,
  "encrypted" text NOT NULL,
  "expires" timestamp(3) with time zone NOT NULL,
  "attempts" integer NOT NULL DEFAULT 0,
  "used" boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX "Code_assignmentId_purpose_idx" ON "Code" ("assignmentId", "purpose");

CREATE TABLE "ParcelChange" (
  "id" text NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "parcelId" text NOT NULL,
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


ALTER TABLE "Offer" ADD FOREIGN KEY ("parcelId") REFERENCES "Parcel"(id);
ALTER TABLE "Assignment" ADD FOREIGN KEY ("parcelId") REFERENCES "Parcel"(id), ADD FOREIGN KEY ("offerId") REFERENCES "Offer"(id);
ALTER TABLE "Code" ADD FOREIGN KEY ("assignmentId") REFERENCES "Assignment"(id);
CREATE UNIQUE INDEX one_active_assignment ON "Assignment"("parcelId") WHERE state IN ('OFFERED','RESERVING','ASSIGNED');
