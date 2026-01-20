import { Injectable } from '@nestjs/common';

import { Prisma, PrismaClient } from '@prisma/client';

@Injectable()
export class SoldesService {
  constructor(private prisma: PrismaClient) {}

  async getSoldes() {
    const existing = await this.prisma.soldes.findFirst();
    if (!existing) {
      //create the soldes if it doesn't exist
      await this.prisma.soldes.create({
        data: {
          solde: 10,
        },
      });
      return this.prisma.soldes.findFirst();
    }
    return existing;
  }

  async updateSoldes(value: number) {
    const existing = await this.prisma.soldes.findFirst();
    if (!existing) {
      throw new Error('Soldes not found');
    }

    return this.prisma.soldes.update({
      where: { id: existing.id },
      data: { solde: value },
    });
  }
}
