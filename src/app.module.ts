import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { StorageModule } from './storage/storage.module';
import { BookingsModule } from './bookings/bookings.module';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { WaitingModule } from './waiting_list/waiting.module';
import { ConfigModule } from '@nestjs/config';
import { StripeModule } from './strip/stripe.module';
import { ExcelModule } from './excel/excel.module';
import { CustomerModule } from './customer/customer.module';
import { ScheduleModule } from '@nestjs/schedule';
import { SoldesModule } from './soldes/soldes.module';
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ServeStaticModule.forRoot({
      rootPath: join(process.cwd(), 'uploads'),
      serveRoot: '/uploads',
      serveStaticOptions: {
        index: false,
        fallthrough: true,
      },
    }),
    ServeStaticModule.forRoot({
      rootPath: join(process.cwd(), 'assets'),
      serveRoot: '/assets',
      serveStaticOptions: {
        index: false,
        fallthrough: true,
      },
    }),
    ScheduleModule.forRoot(),
    AuthModule,
    UsersModule,
    StorageModule,
    BookingsModule,
    WaitingModule,
    StripeModule,
    ExcelModule,
    CustomerModule,
    SoldesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
