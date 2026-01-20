// src/strip/stripe.module.ts
import { Module } from '@nestjs/common';
import { StripeController } from './stripe.controller';
import { StripeService } from './stripe.service';
import { PrismaClient } from '@prisma/client';
import { ConfigModule } from '@nestjs/config';
import { StorageContractService } from 'src/bookings/storage-contract.service';
import { SoldesService } from 'src/soldes/soldes.service';

@Module({
  imports: [ConfigModule],
  controllers: [StripeController],
  providers: [
    {
      provide: 'STRIPE_SECRET_KEY',
      useValue: process.env.STRIPE_SECRET_KEY || 'sk_test_your_default_key',
    },
    StripeService,
    {
      provide: PrismaClient,
      useValue: new PrismaClient(),
    },
    StorageContractService,

    SoldesService,
  ],
  exports: [StripeService],
})
export class StripeModule {}
