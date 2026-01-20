import {
  Body,
  Controller,
  NotFoundException,
  Post,
  Get,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuardCustomer } from './strategies/jwt-auth.guard.customer';

import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { CustomerService } from './customer.service';
import { LoginCustomerDto } from './dto/login-customer.dto';

@Controller('customer')
export class CustomerController {
  constructor(private readonly customer: CustomerService) {}

  //customer login
  @Post('login-customer')
  async login(@Body() body: LoginCustomerDto) {
    try {
      return this.customer.login(body.email, body.password);
    } catch (error) {
      throw NotFoundException;
    }
  }

  //customer profile
  @UseGuards(JwtAuthGuardCustomer)
  @Roles(Role.CUSTOMER)
  @Get('profile-customer')
  async getProfile(@Req() req) {
    const id = req.user.id;
    return this.customer.getProfile(+id);
  }

  //customer units reservations
  @UseGuards(JwtAuthGuardCustomer)
  @Roles(Role.CUSTOMER)
  @Get('units-reservations')
  async getCustomerUnits(@Req() req) {
    const id = req.user.id;
    return this.customer.getCustomerUnits(+id);
  }

  //costomer pyments
  @UseGuards(JwtAuthGuardCustomer)
  @Roles(Role.CUSTOMER)
  @Get('payments')
  async getCustomerPayments(@Req() req) {
    const id = req.user.id;
    return this.customer.getCustomerPayments(+id);
  }

  //cancel customer reservation
  @UseGuards(JwtAuthGuardCustomer)
  @Roles(Role.CUSTOMER)
  @Post('cancel-reservation')
  async cancelReservation(@Req() req, @Body() body) {
    const id = req.user.id;
    const { unitId } = body;
    return this.customer.cancelBooking(unitId, +id);
  }

  //customer update
  @UseGuards(JwtAuthGuardCustomer)
  @Roles(Role.CUSTOMER)
  @Post('update-customer')
  async updateCustomer(@Req() req, @Body() body) {
    const id = req.user.id;
    return this.customer.updateProfile(+id, body);
  }

  //forget password
  @Post('forget-password')
  async forgetPassword(@Body() body) {
    const { email } = body;
    return this.customer.forgotPassword(email);
  }

  //change password
  @UseGuards(JwtAuthGuardCustomer)
  @Roles(Role.CUSTOMER)
  @Post('change-password')
  async changePassword(@Req() req, @Body() body) {
    const id = req.user.id;
    const { oldpassword, password } = body;
    return this.customer.changePassword(+id, oldpassword, password);
  }
}
