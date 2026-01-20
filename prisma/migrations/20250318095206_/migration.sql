/*
  Warnings:

  - Added the required column `endDate` to the `WaitingList` table without a default value. This is not possible if the table is not empty.
  - Added the required column `startDate` to the `WaitingList` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "WaitingList" ADD COLUMN     "description" TEXT,
ADD COLUMN     "endDate" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "startDate" TIMESTAMP(3) NOT NULL;
