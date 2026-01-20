// excel.module.ts
import { Module } from '@nestjs/common';
import { ExcelController } from './excel.controller';
import { ExcelService } from './excel.service';
import { PrismaClient } from '@prisma/client';

@Module({
  controllers: [ExcelController],
  providers: [ExcelService, PrismaClient],
})
export class ExcelModule {}
