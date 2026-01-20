import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { PrismaClient } from '@prisma/client';

// import { sendEmailWithAttachment } from 'src/waiting_list/sender/send_email';
import {
  sendVerificationEmail,
  sendEmailWithPDF,
} from 'src/waiting_list/sender/nod_mailer';
import { StorageContractService } from 'src/bookings/storage-contract.service';
import { SoldesService } from 'src/soldes/soldes.service';
import { log } from 'console';

@Injectable()
export class StripeService {
  private stripe: Stripe;
  private readonly logger = new Logger(StripeService.name);
  // Store session IDs with timestamps for cleanup
  private pendingCheckouts: Map<
    string,
    { bookingId: number; timestamp: number }
  > = new Map();
  // Cleanup interval (15 minutes)
  private readonly CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
  // Session expiration time (30 minutes)
  private readonly SESSION_EXPIRATION_MS = 5 * 60 * 1000;
  fontendUrl = this.configService.get<string>('FRONTEND_URL');
  constructor(
    private configService: ConfigService,
    private prisma: PrismaClient,
    private readonly storageContractService: StorageContractService,
    private soldes: SoldesService,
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

    // Start cleanup timer for abandoned sessions
    this.startCleanupTimer();
  }

  private startCleanupTimer() {
    setInterval(() => {
      this.cleanupAbandonedSessions();
    }, this.CLEANUP_INTERVAL_MS);
  }

  private async cleanupAbandonedSessions() {
    const now = Date.now();
    const expiredSessionIds = [];

    // Find expired sessions
    for (const [sessionId, data] of this.pendingCheckouts.entries()) {
      if (now - data.timestamp > this.SESSION_EXPIRATION_MS) {
        expiredSessionIds.push({ sessionId, bookingId: data.bookingId });
        this.pendingCheckouts.delete(sessionId);
      }
    }

    // Process expired sessions
    for (const { sessionId, bookingId } of expiredSessionIds) {
      try {
        // Check actual session status in Stripe
        const session = await this.stripe.checkout.sessions.retrieve(sessionId);

        if (
          session.status !== 'complete' &&
          session.payment_status !== 'paid'
        ) {
          this.logger.log(
            `Cleaning up abandoned session: ${sessionId} for booking: ${bookingId}`,
          );

          // Update booking status to abandoned
          await this.prisma.booking.update({
            where: { id: bookingId },
            data: {
              status: 'CANCELLED',
              paymentStatus: 'FAILED',
            },
          });

          // Make the unit available again
          const booking = await this.prisma.booking.findUnique({
            where: { id: bookingId },
            select: { unitId: true },
          });

          if (booking) {
            await this.prisma.unit.update({
              where: { id: booking.unitId },
              data: { available: true },
            });
          }
        }
      } catch (error) {
        this.logger.error(
          `Error cleaning up session ${sessionId}: ${error.message}`,
        );
      }
    }
  }

  async createPaymentIntent(bookingId: number) {
    // Get booking details
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        customer: true,
        unit: { include: { storageCenter: true } },
      },
    });

    if (!booking) {
      throw new Error('Booking not found');
    }

    // Create a product
    const product = await this.stripe.products.create({
      name: `Storage Rental: ${
        booking.unit.storageCenter?.name || 'Storage Center'
      }`,
      description: `Unit #${booking.unit.id} - ${
        booking.monthlyPayment ? 'Yearly' : 'Monthly'
      } rental`,
      images: [
        'https://i.pinimg.com/736x/90/3c/a4/903ca4a338419e9f455975e798e25fba.jpg',
      ],
    });

    // Create price
    const price = await this.stripe.prices.create({
      unit_amount: Math.round(booking.totalPrice.toNumber() * 100),
      currency: 'eur',
      recurring: {
        interval: booking.monthlyPayment ? 'year' : 'month',
        interval_count: 1,
      },
      product: product.id,
    });

    // SOLUTION: For subscriptions, create a SetupIntent instead of PaymentIntent
    const setupIntent = await this.stripe.setupIntents.create({
      payment_method_types: ['card'],
      metadata: {
        bookingId: bookingId.toString(),
        customerId: booking.customerId.toString(),
        unitId: booking.unitId.toString(),
        productId: product.id,
        priceId: price.id,
        isSubscription: 'true',
        subscriptionType: booking.monthlyPayment ? 'yearly' : 'monthly',
      },
    });

    // Update booking with setup intent ID
    await this.prisma.booking.update({
      where: { id: bookingId },
      data: {
        StripePaymentId: setupIntent.id,
        status: 'PENDING',
      },
    });

    return {
      clientSecret: setupIntent.client_secret,
      setupIntentId: setupIntent.id,
      isSubscription: true,
    };
  }

  async handleWebhook(signature: string, payload: Buffer) {
    try {
      const event = this.stripe.webhooks.constructEvent(
        payload,
        signature,
        this.configService.get('STRIPE_WEBHOOK_SECRET'),
      );
      log('Received event:', event.type);
      switch (event.type) {
        case 'checkout.session.completed':
          await this.handleCheckoutSessionCompleted(event.data.object);
          break;
        case 'payment_intent.succeeded':
          await this.handlePaymentIntentSucceeded(event.data.object);
          break;
        case 'payment_intent.payment_failed':
          await this.handlePaymentIntentFailed(event.data.object);
          break;
        case 'checkout.session.expired':
          await this.handleCheckoutSessionExpired(event.data.object);
          break;
        case 'checkout.session.async_payment_failed':
          await this.handleCheckoutSessionFailed(event.data.object);
          break;
        case 'setup_intent.succeeded':
          const setupIntent = event.data.object as Stripe.SetupIntent;
          // const paymentIntent = event.data.object as Stripe.PaymentIntent;
          if (setupIntent.metadata?.isSubscription === 'true') {
            // Get booking details
            const bookingId = parseInt(setupIntent.metadata.bookingId);
            const booking = await this.prisma.booking.findUnique({
              where: { id: bookingId },
              include: { customer: true },
            });

            if (!booking) return { received: true };

            // Create or get Stripe customer
            let stripeCustomer: Stripe.Customer;
            try {
              // Find or create Stripe customer
              const customers = await this.stripe.customers.list({
                email: booking.customer.email,
                limit: 1,
              });

              if (customers.data.length > 0) {
                stripeCustomer = customers.data[0];
              } else {
                stripeCustomer = await this.stripe.customers.create({
                  email: booking.customer.email,
                  name: `${booking.customer.firstName} ${booking.customer.lastName}`,
                  phone: booking.customer.phone,
                });
              }

              // Attach payment method to customer
              await this.stripe.paymentMethods.attach(
                setupIntent.payment_method as string,
                { customer: stripeCustomer.id },
              );

              // Set as default payment method
              await this.stripe.customers.update(stripeCustomer.id, {
                invoice_settings: {
                  default_payment_method: setupIntent.payment_method as string,
                },
              });

              // Create subscription
              const subscription = await this.stripe.subscriptions.create({
                customer: stripeCustomer.id,
                items: [{ price: setupIntent.metadata.priceId }],
                default_payment_method: setupIntent.payment_method as string,
                metadata: setupIntent.metadata,
              });

              log('Subscription created:', subscription.id);

              // Update booking with subscription ID
              await this.prisma.booking.update({
                where: { id: bookingId },
                data: {
                  StripePaymentId: subscription.id,
                  status: 'CONFIRMED',
                  paymentStatus: 'PAID',
                },
              });
            } catch (error) {
              this.logger.error(
                `Error creating subscription: ${error.message}`,
              );
            }
          }
          break;
        default:
          this.logger.warn(`Unhandled event type: ${event.type}`);
          break;
      }

      return { received: true };
    } catch (err) {
      console.error('Webhook error:', err.message);
      throw new Error(`Webhook Error: ${err.message}`);
    }
  }

  private async handleCheckoutSessionCompleted(
    session: Stripe.Checkout.Session,
  ) {
    // Ensure metadata exists
    const bookingId = session.metadata?.bookingId;
    if (!bookingId) {
      throw new Error('Booking ID not found in session metadata');
    }

    // Remove from pending checkouts if exists
    this.pendingCheckouts.delete(session.id);

    await this.prisma.booking.update({
      where: { id: parseInt(bookingId) },
      data: {
        StripePaymentId: session.payment_intent as string,
        paymentStatus: 'PAID',
        status: 'CONFIRMED',
      },
    });
  }

  private async handleCheckoutSessionExpired(session: Stripe.Checkout.Session) {
    const bookingId = session.metadata?.bookingId;
    if (!bookingId) {
      this.logger.warn('Session expired but booking ID not found in metadata');
      return;
    }

    this.logger.log(`Checkout session expired for booking ID: ${bookingId}`);

    // Remove from pending checkouts
    this.pendingCheckouts.delete(session.id);

    // Update booking status
    await this.prisma.booking.update({
      where: { id: parseInt(bookingId) },
      data: {
        status: 'CANCELLED',
        paymentStatus: 'FAILED',
      },
    });

    // Make unit available again
    const booking = await this.prisma.booking.findUnique({
      where: { id: parseInt(bookingId) },
      select: { unitId: true },
    });

    if (booking) {
      await this.prisma.unit.update({
        where: { id: booking.unitId },
        data: { available: true },
      });
    }
  }

  private async handleCheckoutSessionFailed(session: Stripe.Checkout.Session) {
    const bookingId = session.metadata?.bookingId;
    if (!bookingId) {
      this.logger.warn('Session failed but booking ID not found in metadata');
      return;
    }

    this.logger.log(`Checkout session failed for booking ID: ${bookingId}`);

    // Remove from pending checkouts
    this.pendingCheckouts.delete(session.id);

    // Update booking status
    await this.prisma.booking.update({
      where: { id: parseInt(bookingId) },
      data: {
        status: 'CANCELLED',
        paymentStatus: 'FAILED',
      },
    });

    // Make unit available again
    const booking = await this.prisma.booking.findUnique({
      where: { id: parseInt(bookingId) },
      select: { unitId: true },
    });

    if (booking) {
      await this.prisma.unit.update({
        where: { id: booking.unitId },
        data: { available: true },
      });
    }
  }

  private async handlePaymentIntentSucceeded(
    paymentIntent: Stripe.PaymentIntent,
  ) {
    let bookingId;
    console.log('PaymentIntent:', paymentIntent);
    try {
      if (!paymentIntent.metadata || !paymentIntent.metadata.bookingId) {
        // Try to find booking by payment intent ID
        const booking = await this.prisma.booking.findFirst({
          where: { StripePaymentId: paymentIntent.id },
        });

        if (!booking) {
          return { received: true };
        }

        bookingId = booking.id;
      } else {
        bookingId = parseInt(paymentIntent.metadata.bookingId);
      }
      //////
      if (paymentIntent.metadata?.isSubscription === 'true') {
        // Get booking details
        const bookingId = parseInt(paymentIntent.metadata.bookingId);
        const booking = await this.prisma.booking.findUnique({
          where: { id: bookingId },
          include: { customer: true },
        });

        if (!booking) return { received: true };

        // Create or get Stripe customer
        let stripeCustomer: Stripe.Customer;
        try {
          // Find or create Stripe customer
          const customers = await this.stripe.customers.list({
            email: booking.customer.email,
            limit: 1,
          });

          if (customers.data.length > 0) {
            stripeCustomer = customers.data[0];
          } else {
            stripeCustomer = await this.stripe.customers.create({
              email: booking.customer.email,
              name: `${booking.customer.firstName} ${booking.customer.lastName}`,
              phone: booking.customer.phone,
            });
          }

          // Attach payment method to customer
          await this.stripe.paymentMethods.attach(
            paymentIntent.payment_method as string,
            { customer: stripeCustomer.id },
          );

          // Set as default payment method
          await this.stripe.customers.update(stripeCustomer.id, {
            invoice_settings: {
              default_payment_method: paymentIntent.payment_method as string,
            },
          });

          // Create subscription
          const subscription = await this.stripe.subscriptions.create({
            customer: stripeCustomer.id,
            items: [{ price: paymentIntent.metadata.priceId }],
            default_payment_method: paymentIntent.payment_method as string,
            metadata: paymentIntent.metadata,
          });

          log('Subscription created:', subscription.id);

          // Update booking with subscription ID
          await this.prisma.booking.update({
            where: { id: bookingId },
            data: {
              StripePaymentId: subscription.id,
              status: 'CONFIRMED',
              paymentStatus: 'PAID',
            },
          });
        } catch (error) {
          this.logger.error(`Error creating subscription: ${error.message}`);
        }
      }
      //////

      const status = await this.prisma.booking.update({
        where: { id: bookingId },
        data: {
          StripePaymentId: paymentIntent.id ?? '',
          paymentStatus: 'PAID',
          status: 'CONFIRMED', // Automatically confirm booking after payment
        },
      });

      if (!status) {
        throw new Error('Booking not found');
      }
      //update unit status
      await this.prisma.unit.update({
        where: { id: status.unitId },
        data: {
          available: false,
        },
      });

      //get customer info from booking
      const booking = await this.prisma.booking.findUnique({
        where: { id: bookingId },
        include: {
          customer: true,
          unit: {
            include: {
              storageCenter: true,
            },
          },
        },
      });
      if (!booking) {
        throw new Error('Booking not found');
      }
      return { received: true };
    } catch (e) {
      return {
        received: false,
      };
    }
  }

  private async handlePaymentIntentFailed(paymentIntent: Stripe.PaymentIntent) {
    const bookingId = parseInt(paymentIntent.metadata.bookingId);

    await this.prisma.booking.update({
      where: { id: bookingId },
      data: {
        paymentStatus: 'FAILED',
      },
    });
  }

  async createCheckoutSession(bookingId: number) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        customer: true,
        unit: {
          include: {
            storageCenter: true,
          },
        },
      },
    });

    if (!booking) {
      throw new Error('Booking not found');
    }

    // Update booking status to pending payment
    await this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: 'PENDING' },
    });

    let session: Stripe.Checkout.Session;
    const commonMetadata = {
      bookingId: bookingId.toString(),
      customerId: booking.customerId.toString(),
      unitId: booking.unitId.toString(),
    };

    if (booking.monthlyPayment) {
      // Handle subscription

      const product = await this.stripe.products.create({
        name: `Storage Rental: ${
          booking.unit.storageCenter?.name || 'Storage Center'
        }`,
        description: `Unit #${booking.unit.id} - Monthly rental`,
        images: [
          'https://i.pinimg.com/736x/90/3c/a4/903ca4a338419e9f455975e798e25fba.jpg',
        ],
      });

      // const solde = await this.soldes.getSoldes();

      // ⚠️ 3. Fix: use solde.value (not solde.solde), assuming your model is:
      // model Soldes { value Int }

      // const discountPercent = solde?.solde || 0;

      // ✅ 4. Apply discount
      // const discountedPrice =
      //   booking.totalPrice.toNumber() * (1 - discountPercent / 100);

      const price = await this.stripe.prices.create({
        unit_amount: Math.round(booking.totalPrice.toNumber() * 100), /// Math.round(discountedPrice * 100), // Assuming monthlyPrice field exists
        currency: 'eur',
        recurring: {
          interval: 'year',
          interval_count: 1,
        },
        product: product.id,
      });

      session = await this.stripe.checkout.sessions.create({
        mode: 'subscription',
        payment_method_types: ['card'],
        success_url: `${this.fontendUrl}payment-success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${this.fontendUrl}payment-cancel?session_id={CHECKOUT_SESSION_ID}`,
        customer_email: booking.customer.email,
        expires_at: Math.floor(Date.now() / 1000) + 1800, // 30 minutes from now
        metadata: commonMetadata,
        subscription_data: {
          metadata: commonMetadata,
        },
        billing_address_collection: 'auto',
        phone_number_collection: { enabled: true },
        line_items: [
          {
            price: price.id,
            quantity: 1,
          },
        ],
      });
    } else {
      // Handle one-time payment
      // const rentalPeriod = booking.durationMonths
      //   ? `${booking.durationMonths} months`
      //   : 'Monthly rental';

      // session = await this.stripe.checkout.sessions.create({
      //   mode: 'payment',
      //   payment_method_types: ['card'],
      //   success_url: `${this.fontendUrl}payment-success?session_id={CHECKOUT_SESSION_ID}`,
      //   cancel_url: `${this.fontendUrl}payment-cancel?session_id={CHECKOUT_SESSION_ID}`,
      //   customer_email: booking.customer.email,
      //   expires_at: Math.floor(Date.now() / 1000) + 1800, // 30 minutes from now
      //   payment_intent_data: {
      //     metadata: commonMetadata,
      //   },
      //   metadata: commonMetadata,
      //   billing_address_collection: 'auto',
      //   phone_number_collection: { enabled: true },
      //   line_items: [
      //     {
      //       price_data: {
      //         currency: 'eur',
      //         product_data: {
      //           name: `Storage Rental: ${
      //             booking.unit.storageCenter?.name || 'Storage Center'
      //           }`,
      //           description: `Unit #${booking.unit.id} - ${rentalPeriod}`,
      //           images: [
      //             'https://i.pinimg.com/736x/90/3c/a4/903ca4a338419e9f455975e798e25fba.jpg',
      //           ],
      //         },
      //         unit_amount: Math.round(booking.totalPrice.toNumber() * 100),
      //       },
      //       quantity: 1,
      //     },
      //   ],
      // });
      const product = await this.stripe.products.create({
        name: `Storage Rental: ${
          booking.unit.storageCenter?.name || 'Storage Center'
        }`,
        description: `Unit #${booking.unit.id} - Monthly rental`,
        images: [
          'https://i.pinimg.com/736x/90/3c/a4/903ca4a338419e9f455975e798e25fba.jpg',
        ],
      });

      // const solde = await this.soldes.getSoldes();

      // ⚠️ 3. Fix: use solde.value (not solde.solde), assuming your model is:
      // model Soldes { value Int }

      // const discountPercent = solde?.solde || 0;

      // ✅ 4. Apply discount
      // const discountedPrice =
      //   booking.totalPrice.toNumber() * (1 - discountPercent / 100);

      const price = await this.stripe.prices.create({
        unit_amount: Math.round(booking.totalPrice.toNumber() * 100), /// Math.round(discountedPrice * 100), // Assuming monthlyPrice field exists
        currency: 'eur',
        recurring: {
          interval: 'month',
          interval_count: 1,
        },
        product: product.id,
      });

      session = await this.stripe.checkout.sessions.create({
        mode: 'subscription',
        payment_method_types: ['card'],
        success_url: `${this.fontendUrl}payment-success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${this.fontendUrl}payment-cancel?session_id={CHECKOUT_SESSION_ID}`,
        customer_email: booking.customer.email,
        expires_at: Math.floor(Date.now() / 1000) + 1800, // 30 minutes from now
        metadata: commonMetadata,
        subscription_data: {
          metadata: commonMetadata,
        },
        billing_address_collection: 'auto',
        phone_number_collection: { enabled: true },
        line_items: [
          {
            price: price.id,
            quantity: 1,
          },
        ],
      });
    }

    // Store the session in pending checkouts
    this.pendingCheckouts.set(session.id, {
      bookingId,
      timestamp: Date.now(),
    });

    this.logger.log(`Checkout session created for booking ID: ${bookingId}`);

    return { checkoutUrl: session.url, sessionId: session.id };
  }

  async getPaymentStatus(sessionId: string) {
    try {
      const session = await this.stripe.checkout.sessions.retrieve(sessionId);
      //pyment id
      const paymentId = session.subscription;

      //get booking id
      const bookingId = session.metadata?.bookingId;
      if (!bookingId) {
        throw new Error('Booking ID not found in session metadata');
      }
      //get customer info in booking
      const booking = await this.prisma.booking.findUnique({
        where: { id: parseInt(bookingId) },
        include: {
          customer: true,
          unit: {
            include: {
              storageCenter: true,
            },
          },
        },
      });
      if (!booking) {
        throw new Error('Booking not found');
      }
      //check if status is paid
      if (session.payment_status === 'paid') {
        await this.prisma.booking.update({
          where: { id: booking.id },
          data: {
            paymentStatus: 'PAID',
            status: 'CONFIRMED',
            StripePaymentId: paymentId.toString(),
          },
        });
        if (booking.unit.available) {
          //update unit status
          await this.prisma.unit.update({
            where: { id: booking.unitId },
            data: {
              available: false,
            },
          });
        }
      }

      return {
        paymentStatus: session.payment_status,
        checkoutStatus: session.status,
        booking: booking,
      };
    } catch (error) {
      this.logger.error(
        `Error retrieving session ${sessionId}: ${error.message}`,
      );
      return {
        paymentStatus: 'unknown',
        checkoutStatus: 'error',
        error: error.message,
      };
    }
  }

  async handlePaymentCancellation(sessionId: string) {
    try {
      const session = await this.stripe.checkout.sessions.retrieve(sessionId);

      // Ensure session exists and has metadata
      if (!session || !session.metadata?.bookingId) {
        throw new Error('Invalid session or missing booking ID');
      }

      const bookingId = parseInt(session.metadata.bookingId);

      // Only cancel if not already completed
      if (session.status !== 'complete' && session.payment_status !== 'paid') {
        this.logger.log(
          `Cancelling booking ID: ${bookingId} from session: ${sessionId}`,
        );

        // Update booking status
        await this.prisma.booking.update({
          where: { id: bookingId },
          data: {
            status: 'CANCELLED',
            paymentStatus: 'FAILED',
          },
        });

        // Make unit available again
        const booking = await this.prisma.booking.findUnique({
          where: { id: bookingId },
          select: { unitId: true },
        });

        if (booking) {
          await this.prisma.unit.update({
            where: { id: booking.unitId },
            data: { available: true },
          });
        }

        // Remove from pending checkouts
        this.pendingCheckouts.delete(sessionId);

        return { success: true, message: 'Booking cancelled successfully' };
      }

      return {
        success: false,
        message: 'Cannot cancel - payment already completed',
      };
    } catch (error) {
      this.logger.error(
        `Error cancelling payment for session ${sessionId}: ${error.message}`,
      );
      return {
        success: false,
        error: error.message,
      };
    }
  }

  //customer sugnature
  async getCustomerSignature(SessionId: string, signature: string) {
    try {
      const session = await this.stripe.checkout.sessions.retrieve(SessionId);
      const bookingId = session.metadata?.bookingId;
      if (!bookingId) {
        throw new Error('Booking ID not found in session metadata');
      }
      //get contract frmo prisma
      const booking = await this.prisma.booking.findUnique({
        where: { id: parseInt(bookingId) },
        include: {
          customer: true,
          unit: {
            include: {
              storageCenter: true,
            },
          },
        },
      });
      if (!booking) {
        throw new Error('Booking not found');
      }

      //get customer from prisma
      const customer = await this.prisma.customer.findUnique({
        where: { id: booking.customerId },
        include: {
          contracts: {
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
      const email = await this.prisma.booking.findUnique({
        where: { id: parseInt(bookingId) },
        include: {
          customer: true,
          unit: {
            include: {
              storageCenter: true,
            },
          },
        },
      });
      const codehtml = this.storageContractService.getCodeHtml(
        {
          center: email.unit.storageCenter?.name,
          address: email.unit.storageCenter?.address,
          mapUrl: email.unit.storageCenter?.city,
          gpsCoordinates: `${email.unit.storageCenter?.lat}, ${email.unit.storageCenter?.lng}`,
          availabilityDate: email.startDate.toString(),
          boxNumber: email.unit.id.toString(),
          boxSize: email.unit.volume.toString(),
        },
        {
          portal: email.unit.storageCenter?.name,
          keyboxCode: email.unit.code,
          keyboxNumber: email.unit.code,
          portalcenter: email.unit.storageCenter.codeGate,
        },
      );

      try {
        await this.prisma.contract.create({
          data: {
            customerId: booking.customerId,
            unitId: booking.unitId,
            startDate: booking.startDate,
            //end date is calculated based on the duration
            endDate: new Date(
              booking.startDate.getTime() +
                booking.durationMonths * 30 * 24 * 60 * 60 * 1000,
            ),
            customerSignature: signature,
            totalPrice: booking.totalPrice,
            bookingId: booking.id,
            status: booking.status,
          },
        });
      } catch (error) {}
      const clientInfo = {
        firstName: booking.customer.firstName,
        lastName: booking.customer.lastName,
        address: booking.customer.address,
        phone: booking.customer.phone,
        email: booking.customer.email,
        isMonthly: booking.monthlyPayment,
        signature: signature,
      };

      const contractTerms = {
        boxNumber: booking.unit.id.toString(),
        surface: booking.unit.volume.toString(),
        startDate: booking.startDate.toString(),
        monthlyPrice: booking.totalPrice.toNumber(),
        duration: booking.durationMonths,
      };
      try {
        console.log('Sending email to customer');
        await sendVerificationEmail({
          id: booking.customerId,
          email_address: booking.customer.email,
          subject: 'Codes d’accès',
          html: codehtml,
        });
        const pdfBuffer = await this.storageContractService.generateContract(
          clientInfo,
          contractTerms,
        );

        //date of now formatted as DD-MM-YYYY
        const date = new Date();
        const formattedDate = `${date.getDate()}-${date.getMonth() + 1}-${date.getFullYear()}`;
        await sendEmailWithPDF({
          to: booking.customer.email,
          subject: 'Contrat de stockage' + booking.unit.storageCenter?.name + ' - ' + formattedDate,
          html: 'Veuillez trouver ci-joint votre contrat de stockage.',
          pdf: pdfBuffer,
          filename: 'contrat_box_services.pdf',
          isPath: false,
        });

        await sendEmailWithPDF({
          to: 'gestion@box-service.eu',
          subject: 'Contrat de stockage' + booking.unit.storageCenter?.name + ' - ' + formattedDate,
          html: 'Veuillez trouver ci-joint votre contrat de stockage.',
          pdf: pdfBuffer,
          filename: 'contrat_box_services.pdf',
          isPath: false,
        });
      } catch (error) {
        throw new Error(`Email wrong:`);
      }

      return true;
    } catch (error) {
      throw new Error(`Error retrieving customer: ${error.message}`);
    }
  }

  //cancel payment bt subscription id
  async cancelPaymentBySubscriptionId(subscriptionId: string) {
    //find booking by subscription id
    const booking = await this.prisma.booking.findFirst({
      where: { StripePaymentId: subscriptionId },
    });
    if (!booking) {
      throw new Error('Booking not found');
    }
    //check if subscription id is valid
    const subscription = await this.stripe.subscriptions.retrieve(
      subscriptionId,
    );
    if (!subscription) {
      throw new Error('Subscription not found');
    }

    if (booking.status !== 'CANCELLED') {
      return {
        success: false,
        message: 'Cannot cancel subscription - booking is not cancelled',
      };
    }
    try {
      const subscription = await this.stripe.subscriptions.cancel(
        subscriptionId,
      );
      if (subscription.status === 'canceled') {
        //send email to customer
        const customer = await this.prisma.customer.findUnique({
          where: { id: booking.customerId },
        });
        if (!customer) {
          throw new Error('Customer not found');
        }

        await this.prisma.unit.update({
          where: { id: booking.unitId },
          data: { available: true },
        });

        //update booking status
        await this.prisma.booking.update({
          where: { id: booking.id },
          data: {
            status: 'CANCELLED',
            paymentStatus: 'FAILED',
            StripePaymentId: subscriptionId,
          },
        });

        await sendVerificationEmail({
          id: customer.id,
          email_address: customer.email,
          subject: 'Confirmation de l’annulation de votre abonnement',
          html: `Bonjour ${customer.firstName} ${customer.lastName},<br><br>

Nous vous confirmons que votre abonnement a été annulé avec succès.<br><br>

Vous ne serez plus facturé à partir de la date d'annulation, et vous continuerez à bénéficier de l’accès à nos services jusqu’à la fin de votre période de facturation actuelle.<br><br>

Nous sommes sincèrement désolés de vous voir partir. Si vous changez d’avis ou souhaitez réactiver votre abonnement, notre équipe est à votre disposition pour vous accompagner.<br><br>

Pour toute question, n’hésitez pas à nous contacter à <a href="mailto:contact@box-service.eu">contact@box-service.eu</a>.<br><br>

Merci pour la confiance que vous nous avez accordée.<br><br>

Bien cordialement,<br>
L’équipe Box-Service<br>
<a href="mailto:contact@box-service.eu">contact@box-service.eu</a>`,
        });

        return {
          success: true,
          message: 'Subscription cancelled successfully',
        };
      } else {
        return { success: false, message: 'Failed to cancel subscription' };
      }
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}
