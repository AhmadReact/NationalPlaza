-- Optional public intro video on a product (YouTube, Facebook, or Instagram).

CREATE TYPE "ProductVideoProvider" AS ENUM ('YOUTUBE', 'FACEBOOK', 'INSTAGRAM');

ALTER TABLE "products" ADD COLUMN "video_url" TEXT;
ALTER TABLE "products" ADD COLUMN "video_provider" "ProductVideoProvider";
