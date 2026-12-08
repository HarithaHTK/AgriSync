-- AlterTable
ALTER TABLE "users" ADD COLUMN     "ai_disabled_sources" TEXT[] DEFAULT ARRAY[]::TEXT[];
