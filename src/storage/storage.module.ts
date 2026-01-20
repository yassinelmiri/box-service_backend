import { Module } from '@nestjs/common';
import { StorageService } from './storage.service';
import { PrismaClient } from '@prisma/client';
import { StorageController } from './storage.controller';
import { JwtService } from '@nestjs/jwt';
import { UnitsService } from './units.service';

@Module({
  imports: [],
  controllers: [StorageController],
  providers: [StorageService, PrismaClient, JwtService, UnitsService],
})
export class StorageModule {}
