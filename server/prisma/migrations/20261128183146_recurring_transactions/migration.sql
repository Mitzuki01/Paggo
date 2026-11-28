-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "origin_id" TEXT,
ADD COLUMN     "recurring" BOOLEAN NOT NULL DEFAULT false;
