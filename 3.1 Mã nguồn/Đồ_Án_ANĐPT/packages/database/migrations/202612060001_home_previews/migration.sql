ALTER TABLE "VideoAsset"
  ADD COLUMN "previewPath" TEXT,
  ADD COLUMN "previewImagePath" TEXT,
  ADD COLUMN "posterPath" TEXT,
  ADD COLUMN "previewDuration" DOUBLE PRECISION,
  ADD COLUMN "previewCreatedAt" TIMESTAMP(3);

ALTER TABLE "VideoAsset" ADD CONSTRAINT "VideoAsset_preview_duration_check"
  CHECK ("previewDuration" IS NULL OR ("previewDuration" > 0 AND "previewDuration" <= 8));
