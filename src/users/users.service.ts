import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserEntity } from './entities/user.entity';
import * as bcrypt from 'bcrypt';
import { PrismaClient, Role } from '@prisma/client';
import Stripe from 'stripe';
import { sendVerificationEmail } from 'src/waiting_list/sender/nod_mailer';
@Injectable()
export class UsersService {
  private stripe: Stripe;
  constructor(
    private prisma: PrismaClient,
    private configService: ConfigService,
  ) {
    const stripeKey = this.configService.get<string>('STRIPE_SECRET_KEY');
    this.stripe = new Stripe(stripeKey, {
      //   apiVersion: '2023-10-16',
    });
  }
  private excludePassword<T extends { password?: string }>(
    user: T,
  ): Omit<T, 'password'> {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { password, ...rest } = user;
    return rest;
  }

  async create(createUserDto: CreateUserDto): Promise<UserEntity> {
    const hashedPassword = await bcrypt.hash(createUserDto.password, 10);

    //check if email is already in use
    const existingUser = await this.prisma.user.findUnique({
      where: { email: createUserDto.email },
    });
    if (existingUser) {
      throw new BadRequestException('Email already in use');
    }
    //check if username is already in use with same phone number
    const existingUserWithPhone = await this.prisma.user.findFirst({
      where: {
        phone: createUserDto.phone,
      },
    });
    if (existingUserWithPhone) {
      throw new BadRequestException('Phone number already in use');
    }
    const user = await this.prisma.user.create({
      data: {
        ...createUserDto,
        password: hashedPassword,
        email: createUserDto.email,
      },
    });

    return this.excludePassword(user);
  }

  async findAll(role: string, id: number): Promise<UserEntity[]> {
    //if role manager, return only users
    if (role === 'MANAGER') {
      const users = await this.prisma.user.findMany({
        where: {
          role: Role.CUSTOMER,
        },
      });
      return users.map((user) => this.excludePassword(user));
    } else {
      //dont return current user

      const users = await this.prisma.user.findMany();
      const filteredUsers = users.filter((user) => user.id !== id);
      return filteredUsers.map((user) => this.excludePassword(user));
    }
  }

  async findOne(id: number): Promise<UserEntity> {
    //check if id is nan
    if (isNaN(id)) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }
    const user = await this.prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    return this.excludePassword(user);
  }

  async update(id: number, updateUserDto: UpdateUserDto): Promise<UserEntity> {
    if (updateUserDto.password) {
      updateUserDto.password = await bcrypt.hash(updateUserDto.password, 10);
    }

    const user = await this.prisma.user.update({
      where: { id },
      data: updateUserDto,
    });

    return this.excludePassword(user);
  }

  async remove(id: number): Promise<UserEntity> {
    const user = await this.prisma.user.delete({
      where: { id },
    });

    return this.excludePassword(user);
  }

  async count(): Promise<number> {
    return this.prisma.user.count();
  }

  async getCustomersWithPaymentDetails() {
    const customers = await this.prisma.customer.findMany({
      include: {
        bookings: {
          include: {
            services: {
              include: {
                service: true,
              },
            },
            unit: {
              include: {
                storageCenter: true,
              },
            },
          },
        },
      },
    });

    const now = new Date();

    return Promise.all(
      customers.map(async (customer) => {
        // Sanitize customer contact info
        const sanitizedCustomer = {
          ...customer,
          email: customer.email,
          phone: customer.phone,
        };

        const bookings = await Promise.all(
          customer.bookings.map(async (booking) => {
            const endDate = new Date(booking.startDate);
            endDate.setMonth(endDate.getMonth() + booking.durationMonths);
            const daysRemaining = Math.ceil(
              (endDate.getTime() - now.getTime()) / (1000 * 3600 * 24),
            );
            const isDeadlineNear = daysRemaining <= 30;

            let paymentDetails = null;
            if (booking.StripePaymentId) {
              try {
                const stripeData = await this.stripe.paymentIntents.retrieve(
                  booking.StripePaymentId,
                );

                // Sanitize Stripe response
                paymentDetails = {
                  id: stripeData.id,
                  amount: stripeData.amount,
                  currency: stripeData.currency,
                  status: stripeData.status,
                  created: new Date(stripeData.created * 1000).toISOString(),
                  metadata: stripeData.metadata,
                };
              } catch (error) {
                console.error('Error fetching Stripe payment:', error);
                paymentDetails = { error: 'Payment details unavailable' };
              }
            }

            return {
              ...booking,
              endDate: endDate.toISOString(),
              isDeadlineNear,
              daysRemaining,
              paymentDetails,
              // Sanitize booking references
              StripePaymentId: undefined, // Remove sensitive ID
              unit: {
                ...booking.unit,
                code: booking.unit.code,
              },
            };
          }),
        );

        return {
          ...sanitizedCustomer,
          bookings,
        };
      }),
    );
  }

  // Helper methods for data masking
  // private maskEmail(email: string): string {
  //   if (!email) return '';
  //   const [name, domain] = email.split('@');
  //   return `${name[0]}***@${domain}`;
  // }

  // private maskPhone(phone: string): string {
  //   if (!phone) return '';
  //   return phone.replace(/\d(?=\d{4})/g, '*');
  // }

  // private maskUnitCode(code: string): string {
  //   return code.replace(/\d/g, '*');
  // }
  //email contact
  async sendContactEmail(
    email: string,
    message: string,
    name: string,
    phone: string,
    subject: string,
  ) {
    await sendVerificationEmail({
      id: 1,
      email_address: this.configService.get('AUTH_EMAIL'),
      subject: subject,
      html: `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Soumission du formulaire de contact</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              line-height: 1.6;
              color: #333;
              max-width: 600px;
              margin: 0 auto;
              padding: 20px;
            }
            .email-container {
              border: 1px solid #e1e1e1;
              border-radius: 5px;
              overflow: hidden;
              box-shadow: 0 2px 10px rgba(0, 0, 0, 0.08);
            }
            .email-header {
              background-color: #2c3e50;
              color: white;
              padding: 20px;
              text-align: center;
            }
            .email-header h1 {
              margin: 0;
              font-size: 24px;
            }
            .email-body {
              padding: 20px;
              background-color: #ffffff;
            }
            .contact-info {
              background-color: #f9f9f9;
              padding: 15px;
              border-radius: 4px;
              margin-bottom: 20px;
            }
            .info-item {
              margin-bottom: 10px;
            }
            .info-label {
              font-weight: bold;
              width: 70px;
              display: inline-block;
            }
            .message-box {
              border-left: 4px solid #2c3e50;
              padding-left: 15px;
              margin-top: 20px;
              margin-bottom: 20px;
            }
            .email-footer {
              background-color: #f5f5f5;
              padding: 15px;
              text-align: center;
              font-size: 14px;
              color: #666;
            }
            .company-name {
              font-weight: bold;
              color: #2c3e50;
            }
          </style>
        </head>
        <body>
          <div class="email-container">
            <div class="email-header">
              <h1>Nouvelle soumission de formulaire de contact</h1>
            </div>
            
            <div class="email-body">
              <div class="contact-info">
                <div class="info-item">
                  <span class="info-label">Nom:</span> ${name}
                </div>
                <div class="info-item">
                  <span class="info-label">Email:</span> ${email}
                </div>
                <div class="info-item">
                  <span class="info-label">Téléphone:</span> ${phone}
                </div>
              </div>
              
              <h3>Message:</h3>
              <div class="message-box">
                ${message.replace(/\n/g, '<br>')}
              </div>
            </div>
            
            <div class="email-footer">
              <p>Ce message a été envoyé depuis le formulaire de contact de votre site Web.</p>
              <p>© ${new Date().getFullYear()} <span class="company-name">Box Service</span>. Tous droits réservés.</p>
            </div>
          </div>
        </body>
        </html>
      `,
    });
  }
}
