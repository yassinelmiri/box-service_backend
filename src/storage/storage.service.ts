import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateStorageDto } from './dto/create-storage.dto';
import { UpdateStorageDto } from './dto/update-storage.dto';
import { PrismaClient } from '@prisma/client';
import { CreateServiceDto } from './dto/create-service.dto';
// import { Decimal } from 'decimal.js';

@Injectable()
export class StorageService {
  constructor(private prisma: PrismaClient) {}

  async create(createStorageDto: CreateStorageDto) {
    //check data
    if (!createStorageDto.name) {
      throw new NotFoundException('Name is required');
    }

    if (!createStorageDto.address) {
      throw new NotFoundException('Address is required');
    }

    if (!createStorageDto.city) {
      throw new NotFoundException('City is required');
    }

    if (!createStorageDto.postalCode) {
      throw new NotFoundException('Postal code is required');
    }

    if (!createStorageDto.lat) {
      throw new NotFoundException('Latitude is required');
    }

    if (!createStorageDto.lng) {
      throw new NotFoundException('Longitude is required');
    }

    if (!createStorageDto.country) {
      throw new NotFoundException('Country is required');
    }

    return this.prisma.storageCenter.create({
      data: {
        name: createStorageDto.name,
        description: createStorageDto.description,
        address: createStorageDto.address,
        city: createStorageDto.city,
        country: createStorageDto.country,
        postalCode: createStorageDto.postalCode,
        lat: createStorageDto.lat,
        lng: createStorageDto.lng,
        codeGate: createStorageDto.codeGate, // Include the codeGate field
        available: true, // Set as available by default
      },
      include: { units: true },
    });
  }

  /**
   * Find all storage centers, optionally filtering by availability
   * @param onlyAvailable Whether to return only available storage centers (default: true)
   * @returns Array of storage centers
   */
  async findAll(onlyAvailable = true) {
    const storage = await this.prisma.storageCenter.findMany({
      // where: onlyAvailable ? { available: true } : {},
      include: {
        units: true,
        bookings: true,
      },
    });

    if (!storage || storage.length === 0) {
      throw new NotFoundException(
        onlyAvailable
          ? 'No available storage centers found'
          : 'No storage centers found',
      );
    }

    // Exclude the unit codes for security
    storage.forEach((storage) => {
      storage.units = storage.units.map((unit) => ({
        ...unit,
        code: undefined,
      }));
    });

    return storage;
  }

  async findOne(id: number, checkAvailability = true) {
    // Make sure id is a number - explicitly convert it
    const numericId = Number(id);

    if (isNaN(numericId)) {
      throw new NotFoundException(`Invalid storage center ID: ${id}`);
    }

    const storage = await this.prisma.storageCenter.findUnique({
      where: {
        id: numericId,
      },
      include: {
        units: true,
        // media: true,
        // services: true,
        bookings: true,
      },
    });

    if (!storage) {
      throw new NotFoundException(`Storage center with ID ${id} not found`);
    }

    // If we need to check availability and the storage center is not available
    if (checkAvailability && !storage.available) {
      throw new NotFoundException(
        `Storage center with ID ${id} is not available`,
      );
    }

    //exclude the units code
    storage.units = storage.units.map((unit) => ({
      ...unit,
      code: undefined,
    }));
    return storage;
  }

  //findStorageCenterByCityNameOrPostalCodeOrAddress
  async findStorageCenterByCityNameOrPostalCodeOrAddress(
    query: string,
    page = 1,
    limit = 10,
    minPrice?: number,
    maxPrice?: number,
    minSize?: number,
    maxSize?: number,
    includeUnavailable = false,
  ) {
    let skip = 0;
    // Calculate skip value based on page and limit
    if (isNaN(limit)) {
      limit = 10;
      skip = 0;
    }
    //protect prices NaN
    if (isNaN(minPrice)) {
      minPrice = undefined;
    }
    if (isNaN(maxPrice)) {
      maxPrice = undefined;
    }

    //protect sizes NaN
    if (isNaN(minSize)) {
      minSize = undefined;
    }
    if (isNaN(maxSize)) {
      maxSize = undefined;
    }
    skip = (page - 1) * limit;

    // Build the where clause with optional filters
    if (query === undefined) {
      query = '';
    }

    // Create the base where clause
    let whereClause: any = {};

    // Only filter for available storage centers if we're not including unavailable ones
    if (!includeUnavailable) {
      whereClause.available = true;
    }

    // Add search criteria if query is provided
    if (query && query.toString().trim().length !== 0) {
      // If we already have availability condition
      if (!includeUnavailable) {
        whereClause = {
          AND: [
            { available: true },
            {
              OR: [
                { city: { contains: query, mode: 'insensitive' } },
                { postalCode: { contains: query, mode: 'insensitive' } },
                { address: { contains: query, mode: 'insensitive' } },
                { name: { contains: query, mode: 'insensitive' } },
                { country: { contains: query, mode: 'insensitive' } },
              ],
            },
          ],
        };
      } else {
        // If we're including all centers regardless of availability
        whereClause = {
          OR: [
            { city: { contains: query, mode: 'insensitive' } },
            { postalCode: { contains: query, mode: 'insensitive' } },
            { address: { contains: query, mode: 'insensitive' } },
            { name: { contains: query, mode: 'insensitive' } },
            { country: { contains: query, mode: 'insensitive' } },
          ],
        };
      }
    }

    const unitFilters: any = {};

    if (minPrice !== undefined || maxPrice !== undefined) {
      unitFilters.pricePerMonth = {
        gte: minPrice !== undefined ? minPrice : undefined,
        lte: maxPrice !== undefined ? maxPrice : undefined,
      };
    }

    if (minSize !== undefined || maxSize !== undefined) {
      unitFilters.AND = [
        { volume: { gte: minSize !== undefined ? minSize : undefined } },
        // { height: { gte: minSize !== undefined ? minSize : undefined } },
        // { width: { gte: minSize !== undefined ? minSize : undefined } },
        // { length: { gte: minSize !== undefined ? minSize : undefined } },
        // { height: { lte: maxSize !== undefined ? maxSize : undefined } },
        // { width: { lte: maxSize !== undefined ? maxSize : undefined } },
        // { length: { lte: maxSize !== undefined ? maxSize : undefined } },
      ];
    }

    if (Object.keys(unitFilters).length > 0) {
      whereClause.units = { some: unitFilters };
    }

    // Get total count for pagination metadata
    const totalCount = await this.prisma.storageCenter.count({
      where: whereClause,
    });
    // Get paginated results
    const storageItems = await this.prisma.storageCenter.findMany({
      where: whereClause,
      include: {
        units: true,
        // services: true,
        bookings: true,
      },
      skip,
      take: limit,
    });

    if (!storageItems.length && totalCount > 0) {
      throw new NotFoundException(
        `No storage centers found for page ${page} with query "${query}"`,
      );
    }

    if (!storageItems.length && totalCount === 0) {
      throw new NotFoundException(
        `No storage centers found with city name, postal code or address containing "${query}"`,
      );
    }

    // Return paginated data with metadata
    //filter the units if minPrice and maxPrice are provided
    if (minPrice !== undefined || maxPrice !== undefined) {
      storageItems.forEach((storage) => {
        storage.units = storage.units.filter((unit) => {
          const pricePerMonth = unit.pricePerMonth.toNumber(); // Convert Decimal to number
          return (
            (minPrice === undefined || pricePerMonth >= minPrice) &&
            (maxPrice === undefined || pricePerMonth <= maxPrice)
          );
        });
      });
    }

    // Add image paths to each unit in each storage center
    storageItems.forEach((storage) => {
      storage.units = storage.units.map((unit) => ({
        ...unit,
        imagePath: this.getUnitImagePathByVolume(unit.volume),
      }));
    });

    // Exclude the units code
    storageItems.forEach((storage) => {
      storage.units = storage.units.map((unit) => ({
        ...unit,
        code: undefined,
      }));
    });

    return {
      data: storageItems,
      meta: {
        total: totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit),
      },
    };
  }

  async update(id: number, updateStorageDto: UpdateStorageDto) {
    if (!updateStorageDto.name) {
      throw new NotFoundException('Name is required');
    }

    if (!updateStorageDto.address) {
      throw new NotFoundException('Address is required');
    }

    if (!updateStorageDto.city) {
      throw new NotFoundException('City is required');
    }

    if (!updateStorageDto.postalCode) {
      throw new NotFoundException('Postal code is required');
    }

    if (!updateStorageDto.lat) {
      throw new NotFoundException('Latitude is required');
    }

    if (!updateStorageDto.lng) {
      throw new NotFoundException('Longitude is required');
    }

    if (!updateStorageDto.country) {
      throw new NotFoundException('Country is required');
    }
    //check if storage center exists
    const storageCenter = await this.prisma.storageCenter.findUnique({
      where: { id },
    });

    if (!storageCenter) {
      throw new NotFoundException(`Storage center with ID ${id} not found`);
    }

    return this.prisma.storageCenter.update({
      where: { id },
      data: {
        name: updateStorageDto.name,
        city: updateStorageDto.city,
        country: updateStorageDto.country,
        description: updateStorageDto.description,
        lat: updateStorageDto.lat,
        lng: updateStorageDto.lng,
        postalCode: updateStorageDto.postalCode,
        codeGate: updateStorageDto.codeGate, // Include the codeGate field in updates
        address: updateStorageDto.address,
        // Don't update 'available' here as it has its own method (hideStorageCenter)
      },
      include: { units: true },
    });
  }

  async remove(id: number) {
    //chek for id
    if (id == null || id == undefined || isNaN(id)) {
      throw new NotFoundException(`Id not found`);
    }
    //check if storage center exists
    const storageCenter = await this.prisma.storageCenter.findUnique({
      where: { id },
      include: { units: true },
    });

    if (!storageCenter) {
      throw new NotFoundException(`Storage center with ID ${id} not found`);
    }

    if (storageCenter.units.length > 0) {
      throw new NotFoundException(
        `Storage center with ID ${id} cannot be removed because it has associated units`,
      );
    }

    return this.prisma.storageCenter.delete({
      where: { id },
    });
  }

  async hideStorageCenter(id: number) {
    // Check for id
    if (id == null || id == undefined || isNaN(id)) {
      throw new NotFoundException(`Id not found`);
    }

    // Check if storage center exists
    const storageCenter = await this.prisma.storageCenter.findUnique({
      where: { id },
      include: {
        units: true,
        bookings: true,
      },
    });

    if (!storageCenter) {
      throw new NotFoundException(`Storage center with ID ${id} not found`);
    }

    // Instead of deleting, mark it as unavailable
    if (!storageCenter.available) {
      return this.prisma.storageCenter.update({
        where: { id },
        data: {
          available: true, // If already unavailable, set it back to available
        },
      });
    }
    return this.prisma.storageCenter.update({
      where: { id },
      data: {
        available: false,
      },
    });
  }

  async getTotalStorageCenters(onlyAvailable = true) {
    return this.prisma.storageCenter.count({
      where: onlyAvailable ? { available: true } : {},
    });
  }

  async findStorageCenterByIdWithFilteredUnits(
    id: number,
    page = 1,
    limit = 10,
    minPrice?: number,
    maxPrice?: number,
    minSize?: number,
    maxSize?: number,
    available?: boolean,
    checkStorageCenterAvailability = true,
  ) {
    //check Argument `id` is missing.
    if (!id) {
      throw new NotFoundException('Argument `id` is missing');
    }
    const storageCenter = await this.prisma.storageCenter.findUnique({
      where: { id },
      include: { units: true },
    });

    if (!storageCenter) {
      throw new NotFoundException(`Storage center with ID ${id} not found`);
    }

    // Check if the storage center is available (for client-facing operations)
    if (checkStorageCenterAvailability && !storageCenter.available) {
      throw new NotFoundException(
        `Storage center with ID ${id} is not available`,
      );
    }

    // Filter units based on the provided criteria
    let filteredUnits = storageCenter.units.filter((unit) => {
      const pricePerMonth = unit.pricePerMonth.toNumber(); // Convert Decimal to number
      const meetsPriceCriteria =
        (minPrice === undefined || pricePerMonth >= minPrice) &&
        (maxPrice === undefined || pricePerMonth <= maxPrice);

      const meetsSizeCriteria =
        (minSize === undefined || unit.volume >= minSize) &&
        (maxSize === undefined || unit.volume <= maxSize);

      const meetsAvailabilityCriteria =
        available === undefined || unit.available === available;

      return (
        meetsPriceCriteria && meetsSizeCriteria && meetsAvailabilityCriteria
      );
    });

    // Add image paths to each unit
    filteredUnits = filteredUnits.map((unit) => ({
      ...unit,
      imagePath: this.getUnitImagePathByVolume(unit.volume),
    }));

    // Implement pagination
    const totalUnits = filteredUnits.length;
    const totalPages = Math.ceil(totalUnits / limit);
    const skip = (page - 1) * limit;

    filteredUnits = filteredUnits.slice(skip, skip + limit);

    // Exclude the units code
    filteredUnits = filteredUnits.map((unit) => ({
      ...unit,
      code: undefined,
    }));
    return {
      ...storageCenter,
      units: filteredUnits,
      meta: {
        totalUnits,
        page,
        limit,
        totalPages,
      },
    };
  }

  getUnitImagePathByVolume(volume: number): string {
    // Map volume ranges to appropriate images
    if (volume <= 6) {
      // Small units (e.g., 5x5x4)
      return '/assets/units/10/STU_5x5x4-600x338.jpg';
    } else if (volume <= 15) {
      // Medium-small units (e.g., 5x10)
      return '/assets/units/10/STU_5x10-600x338.jpg';
    } else if (volume <= 30) {
      // Medium units (e.g., 10x10)
      return '/assets/units/10/STU_10x10-600x338.jpg';
    } else if (volume <= 60) {
      // Medium-large units (e.g., 10x15)
      return '/assets/units/10/STU_10x15-600x338.jpg';
    } else if (volume <= 100) {
      // Large units (e.g., 10x20)
      return '/assets/units/10/STU_10x20-600x338.jpg';
    } else if (volume <= 150) {
      // Extra large units (e.g., 10x25)
      return '/assets/units/10/STU_10x25-600x338.jpg';
    } else {
      // Jumbo units (e.g., 12x30)
      return '/assets/units/10/STU_12x30-600x338.jpg';
    }
  }

  // get_image_path(size: number){
  //   return `http://localhost:3000/storage/images/${size}`;
  // }
  //create service
  async createService(createServiceDto: CreateServiceDto) {
    return this.prisma.service.create({
      data: createServiceDto,
    });
  }

  //find all services
  async findAllServices() {
    const services = await this.prisma.service.findMany();
    if (!services) {
      throw new NotFoundException('No services found');
    }
    return services;
  }

  //find one service
  async findOneService(id: number) {
    const service = await this.prisma.service.findUnique({
      where: { id },
    });
    if (!service) {
      throw new NotFoundException(`Service with ID ${id} not found`);
    }
    return service;
  }

  //update service
  async updateService(id: number, updateServiceDto: CreateServiceDto) {
    const service = await this.prisma.service.findUnique({
      where: { id },
    });
    if (!service) {
      throw new NotFoundException(`Service with ID ${id} not found`);
    }
    return this.prisma.service.update({
      where: { id },
      data: updateServiceDto,
    });
  }

  //delete service
  async removeService(id: number) {
    const service = await this.prisma.service.findUnique({
      where: { id },
    });
    if (!service) {
      throw new NotFoundException(`Service with ID ${id} not found`);
    }
    return this.prisma.service.delete({
      where: { id },
    });
  }

  //volume crud
  async createVolume(volume: number) {
    // Validate the volume value
    if (isNaN(volume) || volume <= 0) {
      throw new NotFoundException('Invalid volume value');
    }
    return this.prisma.volume.create({
      data: {
        value: volume,
      },
    });
  }

  async findAllVolumes() {
    return this.prisma.volume.findMany();
  }

  async findOneVolume(id: number) {
    // Validate the ID
    if (isNaN(id)) {
      throw new NotFoundException(`Invalid volume ID: ${id}`);
    }
    const volume = await this.prisma.volume.findUnique({
      where: { id },
    });
    if (!volume) {
      throw new NotFoundException(`Volume with ID ${id} not found`);
    }
    return volume;
  }

  async updateVolume(id: number, volume: number) {
    // Validate the ID
    if (isNaN(id)) {
      throw new NotFoundException(`Invalid volume ID: ${id}`);
    }
    // Validate the volume value
    if (isNaN(volume) || volume <= 0) {
      throw new NotFoundException('Invalid volume value');
    }
    const volumeToUpdate = await this.prisma.volume.findUnique({
      where: { id },
    });
    if (!volumeToUpdate) {
      throw new NotFoundException(`Volume with ID ${id} not found`);
    }
    return this.prisma.volume.update({
      where: { id },
      data: {
        value: volume,
      },
    });
  }

  async removeVolume(id: number) {
    // Validate the ID
    if (isNaN(id)) {
      throw new NotFoundException(`Invalid volume ID: ${id}`);
    }
    // Check if the volume exists
    // Validate the ID
    if (isNaN(id)) {
      throw new NotFoundException(`Invalid volume ID: ${id}`);
    }
    // Check if the volume exists
    //check if the volume have any units
    const units = await this.prisma.unit.findMany({
      where: { volume: id },
    });
    if (units.length > 0) {
      throw new NotFoundException(
        `Volume with ID ${id} cannot be removed because it has associated units`,
      );
    }
    const volume = await this.prisma.volume.findUnique({
      where: { id },
    });
    if (!volume) {
      throw new NotFoundException(`Volume with ID ${id} not found`);
    }
    return this.prisma.volume.delete({
      where: { id },
    });
  }

  //total volumes
  async getTotalVolumes() {
    return this.prisma.volume.count();
  }
}
