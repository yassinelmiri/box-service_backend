-- DropForeignKey
ALTER TABLE "Unit" DROP CONSTRAINT "Unit_storageCenterId_fkey";

-- AlterTable
ALTER TABLE "Unit" ALTER COLUMN "storageCenterId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "Unit" ADD CONSTRAINT "Unit_storageCenterId_fkey" FOREIGN KEY ("storageCenterId") REFERENCES "StorageCenter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
