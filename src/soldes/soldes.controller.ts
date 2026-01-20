import { Controller, Get, Put, Body, UseGuards } from '@nestjs/common';
import { SoldesService } from './soldes.service';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from 'src/jwt-auth.guard';
import { Roles } from 'src/auth/decorators/roles.decorator';

@Controller('soldes')
export class SoldesController {
  constructor(private readonly soldesService: SoldesService) {}

  //   @Roles(Role.ADMIN, Role.MANAGER)
  //   @UseGuards(JwtAuthGuard)
  @Get()
  getSoldes() {
    return this.soldesService.getSoldes();
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @UseGuards(JwtAuthGuard)
  @Put()
  updateSoldes(@Body('value') value: number) {
    return this.soldesService.updateSoldes(value);
  }
}
