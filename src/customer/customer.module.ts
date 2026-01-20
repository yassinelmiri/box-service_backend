//customer model
import { Module } from '@nestjs/common';
// import { CustomerService } from './customer.service';
// import { CustomerController } from './customer.controller';
import { PrismaClient } from '@prisma/client';
import { CustomerController } from './customer.controller';
import { CustomerService } from './customer.service';
import { JwtStrategyCustomer } from './strategies/jwt.strategy.customer';

@Module({
  controllers: [CustomerController],
  providers: [CustomerService, PrismaClient, JwtStrategyCustomer],
})
export class CustomerModule {}
