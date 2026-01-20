import {
  Controller,
  Post,
  Body,
  Param,
  Headers,
  Req,
  RawBodyRequest,
  UseGuards,
  HttpStatus,
  HttpException,
  Query,
} from '@nestjs/common';
import { JwtAuthGuard } from 'src/jwt-auth.guard';
import { StripeService } from './stripe.service';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
} from '@nestjs/swagger';
import { Request } from 'express';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { Role } from '@prisma/client';

@ApiTags('payments')
@Controller('payments')
export class StripeController {
  constructor(private readonly stripeService: StripeService) {}

  @Post('cancel')
  async cancelPayment(@Query('sessionId') sessionId: string) {
    if (!sessionId) {
      throw new HttpException('sessionId is required', HttpStatus.BAD_REQUEST);
    }

    return this.stripeService.handlePaymentCancellation(sessionId);
  }

  //payment-status?session_id=
  @ApiOperation({ summary: 'Get payment status for a checkout session' })
  @ApiParam({ name: 'session_id', description: 'Checkout session ID' })
  @ApiResponse({
    status: 200,
    description: 'Returns the payment status',
  })
  @ApiResponse({ status: 404, description: 'Session not found' })
  @Post('payment-status')
  async getPaymentStatus(@Body('session_id') sessionId: string) {
    try {
      return await this.stripeService.getPaymentStatus(sessionId);
    } catch (error) {
      throw new HttpException(
        error.message || 'Error getting payment status',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @ApiOperation({ summary: 'Create a payment intent for a booking' })
  @ApiParam({ name: 'bookingId', description: 'Booking ID' })
  @ApiResponse({
    status: 200,
    description: 'Returns client_secret for Stripe payment processing',
  })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  @ApiBearerAuth()
  // @UseGuards(JwtAuthGuard)
  @Post('create-payment-intent/:bookingId')
  async createPaymentIntent(@Param('bookingId') bookingId: string) {
    try {
      return await this.stripeService.createPaymentIntent(+bookingId);
    } catch (error) {
      throw new HttpException(
        error.message || 'Error creating payment intent',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @ApiOperation({ summary: 'Handle Stripe webhook events' })
  @ApiResponse({ status: 200, description: 'Webhook processed successfully' })
  @ApiResponse({ status: 400, description: 'Invalid webhook payload' })
  // In StripeController
  @Post('webhook')
  async handleWebhook(
    @Headers('stripe-signature') signature: string,
    @Req() request: RawBodyRequest<Request>,
  ) {
    if (!request.body) {
      throw new HttpException('Missing raw body', HttpStatus.BAD_REQUEST);
    }

    try {
      return await this.stripeService.handleWebhook(signature, request.body);
    } catch (error) {
      throw new HttpException(error.message, HttpStatus.BAD_REQUEST);
    }
  }

  //POST /payments/create-checkout-session/:bookingId
  @ApiOperation({ summary: 'Create a checkout session for a booking' })
  @ApiParam({ name: 'bookingId', description: 'Booking ID' })
  @ApiResponse({
    status: 200,
    description: 'Returns the checkout session ID',
  })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  @ApiBearerAuth()
  // @UseGuards(JwtAuthGuard)
  @Post('create-checkout-session/:bookingId')
  async createCheckoutSession(@Param('bookingId') bookingId: string) {
    try {
      return await this.stripeService.createCheckoutSession(+bookingId);
    } catch (error) {
      throw new HttpException(
        error.message || 'Error creating checkout session',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  //upload file
  // @Post('upload')
  // async uploadFile(@Body('file') file: Express.Multer.File) {
  //   if (!file) {
  //     throw new HttpException('File is required', HttpStatus.BAD_REQUEST);
  //   }
  //   return this.stripeService.uploadFile(file);
  // }

  //post method get customer sugnature
  // @Post('customer-signature')
  // async getCustomerSignature(@Body('customerId') customerId: string) {
  //   if (!customerId) {
  //     throw new HttpException('customerId is required', HttpStatus.BAD_REQUEST);
  //   }
  //   return this.stripeService.getCustomerSignature(customerId);
  // }
  @ApiOperation({ summary: 'Get payment status for a checkout session' })
  @ApiParam({ name: 'session_id', description: 'Checkout session ID' })
  @ApiResponse({
    status: 200,
    description: 'Returns the payment status',
  })
  @ApiResponse({ status: 404, description: 'Session not found' })
  @Post('customer-signature')
  async CustomerSignature(
    @Body('sessionId') sessionId: string,
    @Body('signature') signature: string,
  ) {
    try {
      return await this.stripeService.getCustomerSignature(
        sessionId,
        signature,
      );
    } catch (error) {
      throw new HttpException(
        error.message || 'Error getting payment status',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  //cancel payment
  @Post('cancel-subscription')
  @Roles(Role.ADMIN, Role.MANAGER)
  @UseGuards(JwtAuthGuard)
  async cancelSubscription(@Body('subscriptionId') subscriptionId: string) {
    if (!subscriptionId) {
      throw new HttpException(
        'subscriptionId is required',
        HttpStatus.BAD_REQUEST,
      );
    }

    return this.stripeService.cancelPaymentBySubscriptionId(subscriptionId);
  }
}
