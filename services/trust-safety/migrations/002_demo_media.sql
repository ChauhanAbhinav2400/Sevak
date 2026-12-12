-- Only the local Firebase emulator demo stores images here. Live deployments use S3.
CREATE TABLE "DemoMedia" (
  "attachmentId" text PRIMARY KEY REFERENCES "Attachment"("id") ON DELETE CASCADE,
  "image" bytea NOT NULL
);
