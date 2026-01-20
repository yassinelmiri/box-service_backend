/*
  Warnings:

  - You are about to drop the column `value` on the `Soldes` table. All the data in the column will be lost.
  - Added the required column `solde` to the `Soldes` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Soldes" DROP COLUMN "value",
ADD COLUMN     "solde" INTEGER NOT NULL;
