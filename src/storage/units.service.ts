import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateUnitDto } from './dto/create-unit.dto';
import { UpdateUnitDto } from './dto/update-unit.dto';
import { PrismaClient } from '@prisma/client';
// import { log } from 'console';

@Injectable()
export class UnitsService {
  constructor(private prisma: PrismaClient) {}

  async create(createUnitDto: CreateUnitDto, images: string[]) {
    const { storageCenterId } = createUnitDto;
    const volume = parseFloat(createUnitDto.volume.toString());
    // const heightf = parseFloat(height.toString());
    // const widthf = parseFloat(width.toString());
    // const lengthf = parseFloat(length.toString());

    //check if storage center exists
    const storageCenter = await this.prisma.storageCenter.findUnique({
      where: { id: +storageCenterId },
    });

    if (!storageCenter) {
      throw new NotFoundException(
        `Storage center with ID ${storageCenterId} not found`,
      );
    }

    //check if values are not valid
    if (isNaN(volume)) {
      throw new BadRequestException('Invalid values');
    }

    //check if volume is not valid
    if (volume <= 0) {
      throw new BadRequestException('Invalid volume');
    }

    //check if price is not valid
    if (isNaN(parseFloat(createUnitDto.pricePerMonth.toString()))) {
      throw new BadRequestException('Invalid price');
    }

    //check if price is not negative
    if (parseFloat(createUnitDto.pricePerMonth.toString()) < 0) {
      throw new BadRequestException('Price cannot be negative');
    }

    const unit = this.prisma.unit.create({
      data: {
        code: createUnitDto.code,
        volume: Math.ceil(volume),
        pricePerMonth: parseFloat(createUnitDto.pricePerMonth.toString()),
        available: true,
        images: images,
        features: createUnitDto.features,
        storageCenter: {
          connect: { id: +storageCenterId },
        },
      },
    });
    //exclode code
    const unitWithoutCode = await unit;
    const { code, ...rest } = unitWithoutCode;
    return rest;
  }

  async findAll() {
    const units = await this.prisma.unit.findMany();
    //firo each unit add storeage center name and last booking date
    const unitsWithStorageCenter = await Promise.all(
      units.map(async (unit) => {
        const storageCenter = await this.prisma.storageCenter.findUnique({
          where: { id: unit.storageCenterId },
        });
        const lastBooking = await this.prisma.booking.findFirst({
          where: { unitId: unit.id },
          include: {
            customer: {
              select: {
                firstName: true,
                lastName: true,
                email: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        });
        return {
          ...unit,
          storageCenterName: storageCenter?.name,
          lastBookingDate: lastBooking?.createdAt,
          booking: lastBooking,
        };
      }),
    );
    //remove code from each unit
    const unitsWithoutCode = unitsWithStorageCenter.map((rest) => rest);
    return unitsWithoutCode;
    // return units.map(({ code, ...rest }) => rest);
  }

  async findOne(id: number) {
    //protrect against sql injection
    if (isNaN(id)) {
      throw new BadRequestException('Invalid ID');
    }
    const unit = await this.prisma.unit.findUnique({
      where: { id },
    });

    if (!unit) {
      throw new NotFoundException(`Unit with ID ${id} not found`);
    }

    const unitWithoutCode = await unit;
    const { code, ...rest } = unitWithoutCode;
    return rest;
  }

  async update(
    id: number,
    updateUnitDto: UpdateUnitDto,
    images?: string[], // Make images optional
  ) {
    const existingUnit = await this.prisma.unit.findUnique({ where: { id } });
    if (!existingUnit) {
      throw new Error('Unit not found');
    }

    const { volume, ...rest } = updateUnitDto;

    const updatedData: any = {};

    // Check rest fields (excluding volume)
    for (const key in rest) {
      const currentValue = rest[key];
      if (currentValue !== undefined && currentValue !== existingUnit[key]) {
        updatedData[key] = currentValue;
      }
    }

    // Handle volume separately
    if (volume !== undefined && volume !== existingUnit.volume) {
      updatedData.volume = volume;
    }

    // Handle availability if provided
    if (
      updateUnitDto.available !== undefined &&
      updateUnitDto.available !== existingUnit.available
    ) {
      updatedData.available = updateUnitDto.available;
    }

    // Update images only if non-empty array is provided
    if (images && images.length > 0) {
      if (JSON.stringify(images) !== JSON.stringify(existingUnit.images)) {
        updatedData.images = images;
      }
    }

    if (Object.keys(updatedData).length === 0) {
      return existingUnit;
    }

    const updatedUnit = await this.prisma.unit.update({
      where: { id },
      data: updatedData,
    });

    return updatedUnit;
  }

  async remove(id: number) {
    const unit = await this.prisma.unit.findUnique({
      where: { id },
      include: {
        bookings: true,
        storageCenter: true,
      },
    });

    if (!unit) {
      throw new NotFoundException(`Unit with ID ${id} not found`);
    }

    if (unit.bookings.length > 0) {
      throw new BadRequestException(
        `Unit with ID ${id} cannot be removed because it has associated bookings`,
      );
    }

    if (unit.storageCenter) {
      await this.prisma.unit.update({
        where: { id },
        data: {
          storageCenter: {
            disconnect: true, // Disconnect instead of connect
          },
        },
      });
    }

    return this.prisma.unit.delete({
      where: { id },
    });
  }

  //total units
  async getTotalUnits() {
    return this.prisma.unit.count();
  }

  async getFilteredUnits(
    minPrice?: number,
    maxPrice?: number,
    minVolume?: number,
    maxVolume?: number,
    available?: boolean,
    storageCenterId?: number,
    volumeId?: number,
  ) {
    // Build the where clause with optional filters
    const whereClause: any = {};

    if (minPrice !== undefined || maxPrice !== undefined) {
      whereClause.pricePerMonth = {
        gte: minPrice !== undefined ? minPrice : undefined,
        lte: maxPrice !== undefined ? maxPrice : undefined,
      };
    }

    if (minVolume !== undefined || maxVolume !== undefined) {
      whereClause.volume = {
        gte: minVolume !== undefined ? minVolume : undefined,
        lte: maxVolume !== undefined ? maxVolume : undefined,
      };
    }

    if (available !== undefined) {
      whereClause.available = available;
    }

    // Add filter by storageCenterId if provided
    if (storageCenterId !== undefined) {
      whereClause.storageCenterId = storageCenterId;
    }

    // If volumeId is provided, we first need to get the volume value
    // then filter units that match this volume
    if (volumeId !== undefined) {
      const volumeRecord = await this.prisma.volume.findUnique({
        where: { id: volumeId },
      });

      if (volumeRecord) {
        whereClause.volume = volumeRecord.value;
      }
    }

    // Query the database with the constructed where clause
    const units = await this.prisma.unit.findMany({
      where: whereClause,
      include: {
        storageCenter: true,
      },
    });

    const unitsWithStorageCenter = await Promise.all(
      units.map(async (unit) => {
        const storageCenter = await this.prisma.storageCenter.findUnique({
          where: { id: unit.storageCenterId },
        });
        const lastBooking = await this.prisma.booking.findFirst({
          where: { unitId: unit.id },
          include: {
            customer: {
              select: {
                firstName: true,
                lastName: true,
                email: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        });
        return {
          ...unit,
          storageCenterName: storageCenter?.name,
          lastBookingDate: lastBooking?.createdAt,
          booking: lastBooking,
        };
      }),
    );

    if (!units.length) {
      throw new NotFoundException('No units found with the specified filters');
    }

    return unitsWithStorageCenter.map((rest) => rest);
  }

  async updateUnitStatus(id: number, available: boolean) {
    return this.prisma.unit.update({
      where: { id },
      data: {
        available,
      },
    });
  }

  async hideUnit(id: number) {
    const unit = await this.prisma.unit.findUnique({
      where: { id },
      include: {
        bookings: true,
        storageCenter: true,
      },
    });

    if (!unit) {
      throw new NotFoundException(`Unit with ID ${id} not found`);
    }

    // If the unit has bookings associated with it, we don't want to delete it
    // Instead, we mark it as not available
    return this.prisma.unit.update({
      where: { id },
      data: {
        available: false,
      },
    });
  }
}
