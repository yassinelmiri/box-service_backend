/*
  Warnings:

  - Added the required column `country` to the `StorageCenter` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "StorageCenter" ADD COLUMN     "country" TEXT NOT NULL;
