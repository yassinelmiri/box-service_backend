import { Module } from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { PrismaClient } from '@prisma/client';
import { BookingsController } from './bookings.controller';
import { StorageContractService } from './storage-contract.service';
import { SoldesService } from 'src/soldes/soldes.service';

@Module({
  controllers: [BookingsController],
  providers: [
    BookingsService,
    StorageContractService,
    PrismaClient,
    SoldesService,
  ],
})
export class BookingsModule {}
