-- Traders: the people a seller buys stock from and sells to, linked to an AgriSync user when they are one.

-- CreateTable
CREATE TABLE "traders" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "user_id" UUID,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "location" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "traders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "traders_owner_id_name_idx" ON "traders"("owner_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "traders_owner_id_user_id_key" ON "traders"("owner_id", "user_id");

-- AddForeignKey
ALTER TABLE "traders" ADD CONSTRAINT "traders_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "traders" ADD CONSTRAINT "traders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

