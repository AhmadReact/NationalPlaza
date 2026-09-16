-- Live LCS tariff quotes at checkout vs A-to-Z pending shipping.

ALTER TABLE "products" ADD COLUMN "weight_grams" INTEGER;

ALTER TABLE "delivery_methods" ADD COLUMN "quotes_live_rates" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "lcs_cities" (
    "id" UUID NOT NULL,
    "lcs_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "name_normalized" TEXT NOT NULL,
    "allow_as_origin" BOOLEAN NOT NULL,
    "allow_as_destination" BOOLEAN NOT NULL,
    "shipment_types" TEXT[] NOT NULL,
    "synced_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lcs_cities_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lcs_cities_lcs_id_key" ON "lcs_cities"("lcs_id");
CREATE INDEX "lcs_cities_name_normalized_idx" ON "lcs_cities"("name_normalized");
CREATE INDEX "lcs_cities_allow_as_destination_idx" ON "lcs_cities"("allow_as_destination");
