/*
  Warnings:

  - You are about to drop the column `unitType` on the `Unit` table. All the data in the column will be lost.
  - You are about to drop the `Service` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `_ServiceToStorageCenter` table. If the table is not empty, all the data it contains will be lost.

*/
-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'MANAGER';

-- DropForeignKey
ALTER TABLE "BookingService" DROP CONSTRAINT "BookingService_serviceId_fkey";

-- DropForeignKey
ALTER TABLE "_ServiceToStorageCenter" DROP CONSTRAINT "_ServiceToStorageCenter_A_fkey";

-- DropForeignKey
ALTER TABLE "_ServiceToStorageCenter" DROP CONSTRAINT "_ServiceToStorageCenter_B_fkey";

-- AlterTable
ALTER TABLE "Unit" DROP COLUMN "unitType";

-- DropTable
DROP TABLE "Service";

-- DropTable
DROP TABLE "_ServiceToStorageCenter";
