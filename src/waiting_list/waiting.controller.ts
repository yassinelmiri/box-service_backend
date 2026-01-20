import { JwtAuthGuard } from 'src/jwt-auth.guard';
import { CreateWaitingDto } from './dto/create-waiting.dto';
import { WaitingService } from './waiting.service';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Role } from '@prisma/client';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { log } from 'console';

@Controller('waiting-list')
export class WaitingController {
  constructor(private readonly waiting: WaitingService) {}

  @Post()
  create(@Body() createWaitingDto: CreateWaitingDto) {
    return this.waiting.create(createWaitingDto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  findAll() {
    return this.waiting.findAll();
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.waiting.remove(id);
  }

  @Get('count')
  count() {
    return this.waiting.count();
  }

  @Post('send-email')
  sendEmail(@Body() body: { id: []; message: string }) {
    const { id, message } = body;
    return this.waiting.sendEmailtocusmuer(id, message);
  }
}
