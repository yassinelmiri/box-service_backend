/*
  Warnings:

  - You are about to drop the column `height` on the `Unit` table. All the data in the column will be lost.
  - You are about to drop the column `length` on the `Unit` table. All the data in the column will be lost.
  - You are about to drop the column `width` on the `Unit` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Unit" DROP COLUMN "height",
DROP COLUMN "length",
DROP COLUMN "width";
