import { Module } from '@nestjs/common';
import { WaitingService } from './waiting.service';
import { PrismaClient } from '@prisma/client';
import { WaitingController } from './waiting.controller';
import { JwtService } from '@nestjs/jwt';

@Module({
  controllers: [WaitingController],
  providers: [WaitingService, PrismaClient, JwtService],
})
export class WaitingModule {}
