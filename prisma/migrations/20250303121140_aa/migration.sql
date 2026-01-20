/*
  Warnings:

  - You are about to drop the column `size` on the `Unit` table. All the data in the column will be lost.
  - You are about to drop the column `weight` on the `Unit` table. All the data in the column will be lost.
  - Added the required column `code` to the `Unit` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "Unit_size_idx";

-- AlterTable
ALTER TABLE "Unit" DROP COLUMN "size",
DROP COLUMN "weight",
ADD COLUMN     "code" TEXT NOT NULL;
