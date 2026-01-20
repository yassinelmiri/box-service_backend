import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { CreateWaitingDto } from './dto/create-waiting.dto';
import { parseISO, isValid } from 'date-fns';
import {
  sendVerificationEmail,
  // sendEmailWithPDF,
} from 'src/waiting_list/sender/nod_mailer';
@Injectable()
export class WaitingService {
  constructor(private prisma: PrismaClient) {}

  async create(createWaitingDto: CreateWaitingDto) {
    //check if unit exists
    //check for the unit id

    const startDate = parseISO(createWaitingDto.startDate);
    // const endDate = parseISO(createWaitingDto.endDate);

    if (!isValid(startDate)) {
      throw new BadRequestException(
        'Invalid date format. Please provide a valid ISO 8601 date.',
      );
    }

    // if (startDate > endDate) {
    //   throw new BadRequestException(
    //     'Start date cannot be greater than end date',
    //   );
    // }
    if (createWaitingDto.unitId == undefined) {
      throw new NotFoundException('Unit not found');
    }
    const unit = await this.prisma.unit.findUnique({
      where: { id: createWaitingDto.unitId },
      include: { storageCenter: true },
    });

    if (!unit) {
      throw new NotFoundException('Unit not found');
    }

    // //check for start date and end date
    // if (createWaitingDto.startDate > createWaitingDto.endDate) {
    //   throw new NotFoundException('Start date cannot be greater than end date');
    // }

    //check if user already in waiting list wht the same unit and dates
    const waitingListExists = await this.prisma.waitingList.findFirst({
      where: {
        unitId: createWaitingDto.unitId,
        email: createWaitingDto.email,
      },
    });

    if (waitingListExists) {
      throw new NotFoundException('User already in waiting list');
    }

    //check if the unit is already booked in dates
    // const bookings = await this.prisma.booking.findMany({
    //   where: {
    //     unitId: createWaitingDto.unitId,
    //     status: {
    //       in: ['PENDING', 'CONFIRMED'],
    //     },
    //     startDate: {
    //       gte: createWaitingDto.startDate,
    //       // lte: createWaitingDto.endDate,
    //     },
    //   },
    // });
    // if (bookings.length > 0) {
    //   throw new NotFoundException('Unit is not available');
    // }

    const waitingList = await this.prisma.waitingList.create({
      data: {
        email: createWaitingDto.email,
        phone: createWaitingDto.phone,
        unitId: createWaitingDto.unitId,
        description: createWaitingDto.description,
        startDate: createWaitingDto.startDate,
      },
    });

    await sendVerificationEmail({
      id: waitingList.id,
      email_address: createWaitingDto.email,
      subject: 'Liste d’attente',
      html: `Vous avez été ajouté(e) à la liste d’attente pour l’unité ${unit.storageCenter.name} à ${unit.storageCenter.name}`,
    });

    return waitingList;
  }

  async findAll() {
    return this.prisma.waitingList.findMany();
  }

  async remove(id: number) {
    if (!id) {
      throw new NotFoundException('Waiting list not found');
    }
    const waitingList = await this.prisma.waitingList.findUnique({
      where: { id },
    });
    if (!waitingList) {
      throw new NotFoundException('Waiting list not found');
    }

    await this.prisma.unit.update({
      where: { id: waitingList.unitId },
      data: {
        waitingList: {
          disconnect: { id },
        },
      },
    });

    return this.prisma.waitingList.delete({
      where: { id },
    });
  }

  count() {
    return this.prisma.waitingList.count();
  }

  async sendEmailtocusmuer(id: [], message: string) {
    if (!id) {
      throw new NotFoundException('Waiting list not found');
    }
    id.forEach(async (element) => {
      //ckeck if element is valid number
      if (isNaN(element) || element < 0 || element == undefined) {
        throw new NotFoundException('Waiting list not found');
      }
      const waitingList = await this.prisma.waitingList.findUnique({
        where: { id: element },
      });

      if (!waitingList) {
        throw new NotFoundException('Waiting list not found');
      }
      await sendVerificationEmail({
        id: waitingList.id,
        email_address: waitingList.email,
        subject: 'Liste d’attente',
        html: message,
      });
    });
  }
}
