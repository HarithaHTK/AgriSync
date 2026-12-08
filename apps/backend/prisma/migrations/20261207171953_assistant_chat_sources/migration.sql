-- AlterTable
ALTER TABLE "assistant_chats" ADD COLUMN     "disabled_sources" TEXT[] DEFAULT ARRAY[]::TEXT[];
