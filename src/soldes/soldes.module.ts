import { Module } from '@nestjs/common';
import { SoldesService } from './soldes.service';
import { SoldesController } from './soldes.controller';
import { PrismaClient } from '@prisma/client';

@Module({
  controllers: [SoldesController],
  providers: [SoldesService, PrismaClient],
})
export class SoldesModule {}
