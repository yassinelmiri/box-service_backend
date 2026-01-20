-- CreateTable
CREATE TABLE "Soldes" (
    "id" SERIAL NOT NULL,
    "value" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Soldes_pkey" PRIMARY KEY ("id")
);
