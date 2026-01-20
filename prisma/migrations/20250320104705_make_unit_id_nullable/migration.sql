-- DropForeignKey
ALTER TABLE "WaitingList" DROP CONSTRAINT "WaitingList_unitId_fkey";

-- AlterTable
ALTER TABLE "WaitingList" ALTER COLUMN "unitId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "WaitingList" ADD CONSTRAINT "WaitingList_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
