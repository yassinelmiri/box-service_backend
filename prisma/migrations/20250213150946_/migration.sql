/*
  Warnings:

  - Added the required column `height` to the `Unit` table without a default value. This is not possible if the table is not empty.
  - Added the required column `length` to the `Unit` table without a default value. This is not possible if the table is not empty.
  - Added the required column `width` to the `Unit` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Unit" ADD COLUMN     "height" DOUBLE PRECISION NOT NULL,
ADD COLUMN     "length" DOUBLE PRECISION NOT NULL,
ADD COLUMN     "volume" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "width" DOUBLE PRECISION NOT NULL;
