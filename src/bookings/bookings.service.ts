import { Injectable, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CreateBookingDto } from './dto/create-booking.dto';
import { UpdateBookingDto } from './dto/update-booking.dto';
import { PrismaClient, BookingStatus, PaymentStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { sendVerificationEmail } from 'src/waiting_list/sender/nod_mailer';

import * as bcrypt from 'bcrypt';
import { SoldesService } from 'src/soldes/soldes.service';
// import e from 'express';

@Injectable()
export class BookingsService {
  constructor(private prisma: PrismaClient, private soldes: SoldesService) {}

  async create(createBookingDto: CreateBookingDto) {
    const unit = await this.prisma.unit.findUnique({
      where: { id: createBookingDto.unitId },
      include: { storageCenter: true },
    });

    if (!unit) {
      throw new NotFoundException('Unit pas trouvée');
    }

    if (!unit.available) {
      throw new NotFoundException('Unit pas disponible');
    }

    let customer = await this.prisma.customer.findUnique({
      where: { email: createBookingDto.email },
    });

    if (!customer) {
      //generate a new password for the customer
      const password = Math.random().toString(36).slice(-8);
      const hashedPassword = await bcrypt.hash(password, 10);
      customer = await this.prisma.customer.create({
        data: {
          firstName: createBookingDto.firstName,
          lastName: createBookingDto.lastName,
          email: createBookingDto.email,
          phone: createBookingDto.phone,
          address: createBookingDto.address,
          postalCode: createBookingDto.postalCode,
          city: createBookingDto.city ?? '',
          country: createBookingDto.country,
          password: hashedPassword,
        },
      });
      //use jwt to send the password to the customer
      await sendVerificationEmail({
        id: customer.id,
        email_address: createBookingDto.email,
        subject: 'Bienvenue chez BoxServices',
        html: `<p>Bienvenue chez BoxServices, ${customer.firstName} !</p>
        <p>Votre compte a été créé avec succès.</p>
        <p>Votre mot de passe est : ${password}</p>
        <p>Merci d'avoir choisi BoxServices !</p>`,
      });

      //send the token to the customer
    }
    if (!customer) {
      throw new NotFoundException('Client pas trouvé');
    }

    const bookings = await this.prisma.booking.findMany({
      where: {
        unitId: createBookingDto.unitId,
        status: {
          in: ['CONFIRMED', 'COMPLETED'],
        },
      },
    });

    if (bookings.length > 0) {
      throw new NotFoundException('Unit pas disponible');
    }

    if (createBookingDto.startDate < new Date()) {
      throw new NotFoundException('Start date must be in the future');
    }

    const services = await this.prisma.service.findMany({
      where: { id: { in: createBookingDto.serviceIds } },
    });

    if (services.length !== createBookingDto.serviceIds.length) {
      throw new NotFoundException('Some services not found');
    }

    const totalPrice = await this.calculateTotalPrice(
      unit.pricePerMonth,
      createBookingDto.monthlyPayment ? 1 : createBookingDto.durationMonths,
    );

    // Calculate the total price of services
    const servicesTotal = services.reduce(
      (acc, service) => acc.add(service.price),
      new Decimal(0),
    );

    // Total booking price
    let totalPriceWithServices = totalPrice;
    if (createBookingDto.monthlyPayment) {
      totalPriceWithServices =
        totalPriceWithServices * 12 + servicesTotal.toNumber();
    }

    if (totalPriceWithServices <= 0) {
      throw new NotFoundException('Total price must be greater than 0');
    }

    const solde = await this.soldes.getSoldes();

    const discountPercent = solde?.solde || 0;

    const discountedPrice =
      totalPriceWithServices * (1 - discountPercent / 100);
    const booking = await this.prisma.booking.create({
      data: {
        totalPrice: createBookingDto.monthlyPayment
          ? discountedPrice
          : totalPriceWithServices,
        status: 'PENDING',
        paymentStatus: 'PENDING',
        unit: { connect: { id: createBookingDto.unitId } },
        startDate: createBookingDto.startDate,
        monthlyPayment: createBookingDto.monthlyPayment,
        durationMonths: createBookingDto.durationMonths,
        customer: { connect: { id: customer.id } },
      },
      include: {
        customer: true,
        unit: { include: { storageCenter: true } },
        services: true,
      },
    });

    // **Create BookingService records**
    await this.prisma.bookingService.createMany({
      data: services.map((service) => ({
        serviceId: service.id,
        bookingId: booking.id,
      })),
    });

    const updatedBooking = await this.prisma.booking.findUnique({
      where: { id: booking.id },
      include: { services: { include: { service: true } } }, // Ensure service details are included
    });

    return {
      ...updatedBooking,
      paymentRequired: true,
      paymentUrl: `/payments/create-checkout-session/${booking.id}`,
    };
  }

  private async calculateTotalPrice(
    unitPrice: Decimal,
    duration: number,
  ): Promise<number> {
    // Convert unitPrice to a number
    const unitPriceNumber = unitPrice.toNumber();

    // Calculate and return the total price
    return unitPriceNumber * duration;
  }

  async findAll() {
    return this.prisma.booking.findMany({
      include: {
        customer: true,
        unit: {
          include: {
            storageCenter: true,
          },
        },
        services: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  //cancel booking
  async cancelBooking(id: number) {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: {
        customer: true,
        unit: {
          include: {
            storageCenter: true,
          },
        },
        services: true,
      },
    });

    if (!booking) {
      throw new NotFoundException(`Booking with ID ${id} not found`);
    }

    //get center name
    const centerName = booking.unit.storageCenter.name;
    //date of cancellation
    const cancellationDate = new Date();
    const cancellationDateString = cancellationDate.toLocaleDateString();
    //date of the end  add 14 days
    const endDate = new Date();
    endDate.setDate(cancellationDate.getDate() + 15);
    const endDateString = endDate.toLocaleDateString();

    await sendVerificationEmail({
      id: booking.customer.id,
      email_address: booking.customer.email,
      subject: 'Confirmation de la résiliation de votre box abonnement',
      html: `Bonjour ${booking.customer.firstName} ${booking.customer.lastName},<br><br>

Nous vous confirmons que votre box abonnement ${centerName} a bien été résilié à compter du ${endDateString}.<br><br>

Nous attendrons donc la restitution des clés à cette date : ${cancellationDateString}.<br><br>

Aucun prélèvement ne sera effectué à partir de cette date : ${cancellationDateString}.<br><br>

Vous continuerez à bénéficier de l’accès à nos services jusqu’à la fin de votre période de facturation en cours, soit jusqu’au ${endDateString}.<br><br>

Nous sommes désolés de vous voir partir et espérons vous retrouver bientôt. Si vous avez des questions ou si vous souhaitez réactiver votre box abonnement, n’hésitez pas à nous contacter à <a href="mailto:contact@box-service.eu">contact@box-service.eu</a>.<br><br>

Merci pour la confiance que vous nous avez accordée.<br><br>

Bien cordialement,<br>
Box-Service<br>
<a href="mailto:contact@box-service.eu">contact@box-service.eu</a>`,
    });

    // Update the booking status to 'CANCELLED'
    return this.prisma.booking.update({
      where: { id },
      data: {
        status: 'CANCELLED',
        updatedAt: new Date(new Date().getTime() + 14 * 24 * 60 * 60 * 1000),
      },
    });
  }

  async findFiltered(status?: string, userId?: number) {
    const where: any = {};

    if (status) {
      where.status = status;
    }

    if (userId) {
      where.userId = userId;
    }

    return this.prisma.booking.findMany({
      where,
      include: {
        customer: true,
        unit: {
          include: {
            storageCenter: true,
          },
        },
        services: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  //get cancelled booking with payment status paid
  async findCancelledBookings() {
    return this.prisma.booking.findMany({
      where: {
        status: 'CANCELLED',
        paymentStatus: 'PAID',
      },
      include: {
        customer: true,
        unit: {
          include: {
            storageCenter: true,
          },
        },
        services: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findByUserId(customerId: number) {
    return this.prisma.booking.findMany({
      where: { customerId },
      include: {
        customer: true,
        unit: {
          include: {
            storageCenter: true,
          },
        },
        services: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async getBookingStats() {
    const [
      totalCount,
      pendingCount,
      confirmedCount,
      cancelledCount,
      revenueData,
    ] = await Promise.all([
      this.prisma.booking.count(),
      this.prisma.booking.count({ where: { status: 'PENDING' } }),
      this.prisma.booking.count({ where: { status: 'CONFIRMED' } }),
      this.prisma.booking.count({ where: { status: 'CANCELLED' } }),
      this.prisma.booking.groupBy({
        by: ['paymentStatus'],
        _sum: {
          totalPrice: true,
        },
      }),
    ]);

    // Calculate total revenue from paid bookings
    const paidBookings = revenueData.find(
      (item) => item.paymentStatus === 'PAID',
    );
    const totalRevenue = paidBookings ? paidBookings._sum.totalPrice : 0;

    // Get monthly booking counts for the current year
    const currentYear = new Date().getFullYear();
    const startOfYear = new Date(currentYear, 0, 1);

    const monthlyBookings = await this.prisma.booking.groupBy({
      by: ['createdAt'],
      where: {
        createdAt: {
          gte: startOfYear,
        },
      },
      _count: {
        id: true,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    return {
      totalBookings: totalCount,
      statusCounts: {
        pending: pendingCount,
        confirmed: confirmedCount,
        cancelled: cancelledCount,
      },
      totalRevenue,
      monthlyBookings,
    };
  }

  async findOne(id: number) {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: {
        customer: true,
        unit: {
          include: {
            storageCenter: true,
          },
        },
        services: true,
      },
    });

    if (!booking) {
      throw new NotFoundException(`Booking with ID ${id} not found`);
    }

    return booking;
  }

  async update(id: number, updateBookingDto: UpdateBookingDto) {
    // Check if the booking exists
    await this.findOne(id);

    return this.prisma.booking.update({
      where: { id },
      data: updateBookingDto,
      include: {
        customer: true,
        unit: {
          include: {
            storageCenter: true,
          },
        },
        services: true,
      },
    });
  }

  async updateStatus(id: number, status: string) {
    // Check if the booking exists
    await this.findOne(id);

    // Convert string status to enum type
    const bookingStatus = status as BookingStatus;

    return this.prisma.booking.update({
      where: { id },
      data: { status: bookingStatus },
      include: {
        customer: true,
        unit: {
          include: {
            storageCenter: true,
          },
        },
        services: true,
      },
    });
  }

  async updatePaymentStatus(id: number, paymentStatus: string) {
    // Check if the booking exists
    await this.findOne(id);

    // Convert string paymentStatus to enum type
    const bookingPaymentStatus = paymentStatus as PaymentStatus;
    return this.prisma.booking.update({
      where: { id },
      data: { paymentStatus: bookingPaymentStatus },
      include: {
        customer: true,
        unit: {
          include: {
            storageCenter: true,
          },
        },
        services: true,
      },
    });
  }

  async remove(id: number) {
    // Ensure booking exists
    await this.findOne(id);

    // Remove related booking services
    await this.prisma.bookingService.deleteMany({
      where: { bookingId: id },
    });

    //remove booking from contracts
    await this.prisma.contract.deleteMany({
      where: { bookingId: id },
    });

    //update unit availability
    await this.prisma.unit.updateMany({
      where: { bookings: { some: { id } } },
      data: { available: true },
    });

    // Delete the booking itself and return it
    return this.prisma.booking.delete({
      where: { id },
      include: {
        customer: true,
        unit: true,
        services: { include: { service: true } },
      },
    });
  }

  /**
   * Check if a booking period has expired and send payment reminder
   * @param bookingId The ID of the booking to check
   */
  async checkBookingExpiration(bookingId: number): Promise<void> {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        customer: true,
        unit: true,
      },
    });

    if (!booking) {
      return;
    }

    if (booking.status !== 'CONFIRMED') {
      return; // Only check confirmed bookings
    }

    // Calculate end date (startDate + durationMonths)
    const endDate = new Date(booking.startDate);
    endDate.setMonth(endDate.getMonth() + booking.durationMonths);

    // Check if booking has expired (today >= endDate)
    const today = new Date();
    if (today >= endDate) {
      await this.sendRenewalEmail(booking);

      // Update booking status if needed
      // Depending on your business logic, you might want to change the status here
      // await this.updateStatus(bookingId, 'RENEWAL_NEEDED');
    }
  }

  /**
   * Send a renewal email to the customer
   */
  private async sendRenewalEmail(booking: any): Promise<void> {
    const { customer, unit } = booking;

    const renewalLink = `/booking/${unit.id}`;

    await sendVerificationEmail({
      id: customer.id,
      email_address: customer.email,
      subject: 'Renouvellement de votre location chez BoxServices',
      html: `<p>Bonjour ${customer.firstName},</p>
      <p>Votre période de location pour l'unité ${unit.storageCenter} est terminée.</p>
      <p>Si vous souhaitez continuer à utiliser nos services, veuillez renouveler votre location.</p>
      <p>Pour renouveler, <a href="${process.env.FRONTEND_URL}${renewalLink}">cliquez ici</a>.</p>
      <p>Si vous avez des questions, n'hésitez pas à nous contacter.</p>
      <p>Merci d'avoir choisi BoxServices !</p>`,
    });
  }

  /**
   * Daily job to check all bookings and send reminders if needed
   * Runs every day at midnight
   */
  @Cron('0 0 * * *') // Runs at 00:00 every day
  async checkAllBookingsDaily(): Promise<void> {
    try {
      // Get all confirmed bookings
      const bookings = await this.prisma.booking.findMany({
        where: {
          status: 'CONFIRMED',
          paymentStatus: 'PAID',
        },
        include: {
          customer: true,
          unit: true,
        },
      });

      // Define thresholds for notifications (1 day before expiration, on expiration day)
      const today = new Date();

      for (const booking of bookings) {
        // Calculate end date based on start date and duration
        const endDate = new Date(booking.startDate);
        endDate.setMonth(endDate.getMonth() + booking.durationMonths);

        // Calculate days until expiration
        const daysUntilExpiration = Math.ceil(
          (endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
        );

        // Send reminders based on thresholds
        if (daysUntilExpiration <= 0) {
          await this.sendRenewalEmail(booking);
        } else if (daysUntilExpiration === 1) {
          await this.sendExpirationReminderEmail(booking, 1);
        } else if (daysUntilExpiration === 7) {
          await this.sendExpirationReminderEmail(booking, 7);
        } else if (daysUntilExpiration === 15) {
          await this.sendExpirationReminderEmail(booking, 15);
        }
      }
    } catch (error) {}
  }

  /**
   * Send an expiration reminder email to the customer before booking expires
   */
  private async sendExpirationReminderEmail(
    booking: any,
    daysRemaining: number,
  ): Promise<void> {
    const { customer, unit } = booking;

    const renewalLink = `/booking/${unit.id}`;

    let subject, message;

    if (daysRemaining === 1) {
      subject = 'Votre location expire demain - BoxServices';
      message = `<p>Bonjour ${customer.firstName},</p>
      <p>Votre période de location pour l'unité ${unit.name} expire <strong>demain</strong>.</p>
      <p>Pour éviter toute interruption de service, veuillez renouveler votre location.</p>`;
    } else {
      subject = `Votre location expire dans ${daysRemaining} jours - BoxServices`;
      message = `<p>Bonjour ${customer.firstName},</p>
      <p>Votre période de location pour l'unité ${unit.name} expire dans <strong>${daysRemaining} jours</strong>.</p>
      <p>Pour assurer la continuité de votre service, nous vous invitons à renouveler votre location.</p>`;
    }

    await sendVerificationEmail({
      id: customer.id,
      email_address: customer.email,
      subject: subject,
      html: `${message}
      <p>Pour renouveler, <a href="${process.env.FRONTEND_URL}${renewalLink}">cliquez ici</a>.</p>
      <p>Si vous avez des questions, n'hésitez pas à nous contacter.</p>
      <p>Merci d'avoir choisi BoxServices !</p>`,
    });
  }
}
