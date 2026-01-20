import {
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as jwt from 'jsonwebtoken';
import { StripeService } from 'src/strip/stripe.service';
import Stripe from 'stripe';
import {
  sendVerificationEmail,
  // sendEmailWithPDF,
} from 'src/waiting_list/sender/nod_mailer';
@Injectable()
export class CustomerService {
  private stripe: Stripe;
  private readonly logger = new Logger(StripeService.name);
  constructor(
    private prisma: PrismaClient,
    private configService: ConfigService,
  ) {
    const stripeKey = this.configService.get<string>('STRIPE_SECRET_KEY');

    if (!stripeKey) {
      this.logger.error(
        'STRIPE_SECRET_KEY is missing in environment variables',
      );
      throw new Error('STRIPE_SECRET_KEY environment variable is required');
    }

    this.logger.log('Initializing Stripe with API key');
    this.stripe = new Stripe(stripeKey, {
      //   apiVersion: '2023-10-16',
    });
  }

  async login(email: string, password: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { email },
    });

    if (!customer || !(await bcrypt.compare(password, customer.password))) {
      throw new UnauthorizedException('Email ou mot de passe invalide');
    }

    const token = jwt.sign(
      { id: customer.id, email: customer.email },
      process.env.JWT_SECRET,
      { expiresIn: '1h' },
    );

    return {
      access_token: token,
    };
  }

  //GET customer profile
  async getProfile(customerId: number) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });

    if (!customer) {
      throw new Error('Customer not found');
    }

    return customer;
  }

  async validateUser(payload: any) {
    if (!payload || !payload.id) {
      throw new UnauthorizedException('Invalid token');
    }
    const customer = await this.prisma.customer.findUnique({
      where: { id: payload.id },
    });

    if (!customer) {
      throw new UnauthorizedException('Invalid token');
    }

    return customer;
  }

  //get costomer units reservations
  async getCustomerUnits(customerId: number) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      include: {
        bookings: {
          where: {
            status: 'CONFIRMED',
          },
          include: {
            unit: {
              include: {
                storageCenter: true,
              },
            },
            services: {
              include: {
                service: true,
              },
            },
          },
        },
      },
    });

    if (!customer) {
      throw new Error('Customer not found');
    }

    return customer.bookings.map((booking) => ({
      unitId: booking.unitId,
      unitCode: booking.unit.code,
      unitVolume: booking.unit.volume,
      unitPrice: booking.unit.pricePerMonth,
      unitImages: booking.unit.images,
      unitStorageCenter: booking.unit.storageCenter.name,
      unitStorageCenterAddress: booking.unit.storageCenter.address,
      unitStorageCenterCity: booking.unit.storageCenter.city,
      unitStorageCenterCountry: booking.unit.storageCenter.country,
      duration: booking.durationMonths,
      startDate: booking.startDate,
      lat: booking.unit.storageCenter.lat,
      lng: booking.unit.storageCenter.lng,
      bookingId: booking.id,
      bookingLastUpdate: booking.updatedAt,
      services: booking.services,
    }));
  }

  //get customer payments
  async getCustomerPayments(customerId: number) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      include: {
        bookings: {
          include: {
            unit: {
              include: {
                storageCenter: true,
              },
            },
          },
        },
      },
    });

    if (!customer) {
      throw new Error('Customer not found');
    }

    const payments = customer.bookings.map((booking) => ({
      unitId: booking.unitId,
      paymentStatus: booking.paymentStatus,
      stripePaymentId: booking.StripePaymentId,
      amount: booking.totalPrice,
    }));

    const stripePayments = await Promise.all(
      payments.map(async (payment) => {
        try {
          const stripePayment = await this.stripe.paymentIntents.retrieve(
            payment.stripePaymentId,
            { expand: ['customer'] },
          );

          return {
            unitId: payment.unitId,
            paymentStatus: payment.paymentStatus,
            stripePaymentId: payment.stripePaymentId,
            amount: payment.amount,
            stripe: {
              object: stripePayment.object,
              status: stripePayment.status,
              payment_method_types: stripePayment.payment_method_types,
              metadata: stripePayment.metadata,
              confirmation_method: stripePayment.confirmation_method,
              //   amount: stripePayment.amount / 100, // Convert from cents to base currency
            },
          };
        } catch (err) {
          return {
            ...payment,
            error: 'Stripe payment not found',
          };
        }
      }),
    );

    return stripePayments;
  }

  //get deadline for payment
  //cansel booking
  async cancelBooking(unitId: number, userId: number) {
    const booking = await this.prisma.booking.findFirst({
      where: {
        unitId: unitId,
        customerId: userId,
        status: 'CONFIRMED',
      },
      include: {
        unit: true,
      },
    });
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }
    const stripePayment = await this.stripe.paymentIntents.retrieve(
      booking.StripePaymentId,
    );
    if (stripePayment.status !== 'succeeded') {
      throw new NotFoundException(
        'Payment not completed. Cannot cancel booking',
      );
    }
    if (booking.status !== 'CONFIRMED') {
      throw new NotFoundException('Booking not confirmed');
    }
    if (booking.startDate > new Date()) {
      throw new NotFoundException(
        'Booking cannot be cancelled after the start date',
      );
    }

    const updatedBooking = await this.prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: 'CANCELLED',
      },
    });

    //update unit status to available
    await this.prisma.unit.update({
      where: { id: booking.unitId },
      data: {
        available: true,
      },
    });

    return {
      message: 'Booking cancelled successfully',
      booking: updatedBooking,
    };
  }

  //update customer profile
  async updateProfile(customerId: number, data: any) {
    //check data
    if (!data) {
      throw new NotFoundException('No data provided for update');
    }
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    try {
      const updatedCustomer = await this.prisma.customer.update({
        where: { id: customerId },
        data,
      });
      return updatedCustomer;
    } catch (error) {
      this.logger.error('Error updating customer', error);
      throw new NotFoundException('Error updating customer');
    }
  }

  //forgot password
  async forgotPassword(email: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { email },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    const newPassword = Math.random().toString(36).slice(-8);
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await this.prisma.customer.update({
      where: { email },
      data: { password: hashedPassword },
    });

    // Send email with the reset password link
    // await sendResetPasswordEmail(customer.email, uniqueString);
    await sendVerificationEmail({
      id: customer.id,
      email_address: customer.email,
      subject: 'Réinitialisation de mot de passe',
      html: `<p>Votre nouveau mot de passe est : ${newPassword}</p>`,
    });
    return {
      message: 'Reset password email sent',
    };
  }

  //change password
  async changePassword(
    customerId: number,
    oldPassword: string,
    newPassword: string,
  ) {
    if (!oldPassword || !newPassword) {
      throw new NotFoundException('Old password or new password is missing');
    }
    if (oldPassword === newPassword) {
      throw new NotFoundException('Old password and new password are the same');
    }
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    // if (!(await bcrypt.compare(oldPassword, customer.password))) {
    //   throw new UnauthorizedException('Old password is incorrect');
    // }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await this.prisma.customer.update({
      where: { id: customerId },
      data: { password: hashedPassword },
    });

    // Send email with the confirmation of password change
    await sendVerificationEmail({
      id: customer.id,
      email_address: customer.email,
      subject: 'Changement de mot de passe',
      html: `<p>Votre mot de passe a été changé avec succès.</p>`,
    });

    return {
      message: 'Password changed successfully',
    };
  }
}
