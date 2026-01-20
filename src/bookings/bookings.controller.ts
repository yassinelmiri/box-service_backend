import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Query,
  HttpStatus,
  HttpException,
  // Res,
} from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { UpdateBookingDto } from './dto/update-booking.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from 'src/jwt-auth.guard';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { StorageContractService } from './storage-contract.service';
import { JwtAuthGuardCustomer } from 'src/customer/strategies/jwt-auth.guard.customer';
// import { Response } from 'express';
@ApiTags('bookings')
@ApiBearerAuth()
@Controller('bookings')
// @UseGuards(JwtAuthGuard)
export class BookingsController {
  constructor(
    private readonly bookingsService: BookingsService,

    private readonly storageContractService: StorageContractService,
  ) {}

  // @Get('generate-contract')
  // async generateContract(@Res() res: Response) {
  //   const clientInfo = {
  //     firstName: 'Vincent',
  //     lastName: 'Vitte',
  //     address: '7 lieu-dit moreau, 17270, Cercoux',
  //     phone: '0669916534',
  //     email: 'vincentvitte@gmail.com',
  //   };

  //   const contractTerms = {
  //     boxNumber: '117-4',
  //     surface: '7 m2',
  //     startDate: '28/02/2025',
  //     monthlyPrice: 89,
  //     deposit: 0,
  //     fees: 24,
  //   };

  //   const paymentDetails = {
  //     iban: 'FR7610907000963622115404211',
  //     bic: 'CCBPFRPPBDX',
  //   };

  //   try {
  //     console.log('Controller: Requesting contract generation...');
  //     const pdfBuffer = await this.storageContractService.generateContract(
  //       clientInfo,
  //       contractTerms,
  //       paymentDetails,
  //     );
  //     console.log('Controller: Contract buffer received. Sending response...');

  //     res.setHeader('Content-Type', 'application/pdf');
  //     res.setHeader(
  //       'Content-Disposition',
  //       'attachment; filename=contract_with_report.pdf',
  //     ); // Updated filename
  //     res.send(pdfBuffer);
  //     console.log('Controller: Response sent.');
  //   } catch (error) {
  //     console.error('Controller: Error generating PDF contract:', error);
  //     // Send an appropriate error response
  //     res
  //       .status(500)
  //       .send(
  //         `Error generating PDF: ${error.message || 'Internal Server Error'}`,
  //       );
  //   }
  // }

  @ApiOperation({ summary: 'Create a new booking' })
  @ApiResponse({
    status: 201,
    description: 'The booking has been successfully created.',
  })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @Post()
  create(@Body() createBookingDto: CreateBookingDto) {
    return this.bookingsService.create(createBookingDto);
  }

  @ApiOperation({ summary: 'Get all bookings' })
  @ApiQuery({
    name: 'status',
    required: false,
    description: 'Filter by booking status',
  })
  @ApiQuery({
    name: 'userId',
    required: false,
    description: 'Filter by user ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Returns all bookings, optionally filtered.',
  })
  @Get()
  @Roles(Role.ADMIN, Role.MANAGER)
  @UseGuards(JwtAuthGuard)
  findAll(@Query('status') status?: string, @Query('userId') userId?: string) {
    if (status || userId) {
      return this.bookingsService.findFiltered(
        status,
        userId ? +userId : undefined,
      );
    }
    return this.bookingsService.findAll();
  }

  @ApiOperation({ summary: 'Get bookings for a specific user' })
  @ApiParam({ name: 'userId', description: 'User ID' })
  @ApiResponse({
    status: 200,
    description: 'Returns all bookings for the user.',
  })
  @Get('user/:userId')
  findUserBookings(@Param('userId') userId: string) {
    return this.bookingsService.findByUserId(+userId);
  }

  @ApiOperation({ summary: 'Get booking statistics' })
  @ApiResponse({ status: 200, description: 'Returns booking statistics.' })
  @Get('stats')
  @Roles(Role.ADMIN, Role.MANAGER)
  @UseGuards(JwtAuthGuard)
  getBookingStats() {
    return this.bookingsService.getBookingStats();
  }

  @ApiOperation({ summary: 'Get a booking by id' })
  @ApiParam({ name: 'id', description: 'Booking ID' })
  @ApiResponse({ status: 200, description: 'Returns the booking.' })
  @ApiResponse({ status: 404, description: 'Booking not found.' })
  @Get(':id')
  @Roles(Role.ADMIN, Role.MANAGER)
  @UseGuards(JwtAuthGuard)
  findOne(@Param('id') id: string) {
    return this.bookingsService.findOne(+id);
  }

  @ApiOperation({ summary: 'Update a booking' })
  @ApiParam({ name: 'id', description: 'Booking ID' })
  @ApiResponse({
    status: 200,
    description: 'The booking has been successfully updated.',
  })
  @ApiResponse({ status: 404, description: 'Booking not found.' })
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateBookingDto: UpdateBookingDto) {
    return this.bookingsService.update(+id, updateBookingDto);
  }

  @ApiOperation({ summary: 'Update booking status' })
  @ApiParam({ name: 'id', description: 'Booking ID' })
  @ApiResponse({
    status: 200,
    description: 'The booking status has been successfully updated.',
  })
  @ApiResponse({ status: 404, description: 'Booking not found.' })
  @ApiResponse({ status: 400, description: 'Invalid status.' })
  @Patch(':id/status')
  @Roles(Role.ADMIN, Role.MANAGER)
  @UseGuards(JwtAuthGuard)
  updateStatus(@Param('id') id: string, @Body('status') status: string) {
    if (!['PENDING', 'CONFIRMED', 'CANCELLED'].includes(status)) {
      throw new HttpException(
        'Invalid status value. Must be one of: PENDING, CONFIRMED, CANCELLED',
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.bookingsService.updateStatus(+id, status);
  }

  @ApiOperation({ summary: 'Update booking payment status' })
  @ApiParam({ name: 'id', description: 'Booking ID' })
  @ApiResponse({
    status: 200,
    description: 'The booking payment status has been successfully updated.',
  })
  @ApiResponse({ status: 404, description: 'Booking not found.' })
  @ApiResponse({ status: 400, description: 'Invalid payment status.' })
  @Patch(':id/payment-status')
  @Roles(Role.ADMIN)
  @Roles(Role.ADMIN, Role.MANAGER)
  @UseGuards(JwtAuthGuard)
  updatePaymentStatus(
    @Param('id') id: string,
    @Body('paymentStatus') paymentStatus: string,
  ) {
    if (!['PENDING', 'PAID', 'OVERDUE'].includes(paymentStatus)) {
      throw new HttpException(
        'Invalid payment status value. Must be one of: PENDING, PAID, OVERDUE',
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.bookingsService.updatePaymentStatus(+id, paymentStatus);
  }

  @ApiOperation({ summary: 'Delete a booking' })
  @ApiParam({ name: 'id', description: 'Booking ID' })
  @ApiResponse({
    status: 200,
    description: 'The booking has been successfully deleted.',
  })
  @ApiResponse({ status: 404, description: 'Booking not found.' })
  @Delete(':id')
  @Roles(Role.ADMIN)
  remove(@Param('id') id: string) {
    return this.bookingsService.remove(+id);
  }

  //cancel booking
  @ApiOperation({ summary: 'Cancel a booking' })
  @ApiParam({ name: 'id', description: 'Booking ID' })
  @ApiResponse({
    status: 200,
    description: 'The booking has been successfully cancelled.',
  })
  @ApiResponse({ status: 404, description: 'Booking not found.' })
  @ApiResponse({ status: 400, description: 'Booking cannot be cancelled.' })
  @Patch(':id/cancel')
  @Roles(Role.CUSTOMER)
  @UseGuards(JwtAuthGuardCustomer)
  cancelBooking(@Param('id') id: string) {
    return this.bookingsService.cancelBooking(+id);
  }

  //find cancled bookings
  @ApiOperation({ summary: 'Get all cancelled bookings' })
  @ApiResponse({
    status: 200,
    description: 'Returns all cancelled bookings.',
  })
  @ApiResponse({ status: 404, description: 'No cancelled bookings found.' })
  @Get('/all/cancelled')
  @Roles(Role.ADMIN, Role.MANAGER)
  @UseGuards(JwtAuthGuard)
  findCancelledBookings() {
    return this.bookingsService.findCancelledBookings();
  }
}
