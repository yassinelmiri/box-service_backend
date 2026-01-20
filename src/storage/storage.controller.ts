import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  UploadedFiles,
  Query,
} from '@nestjs/common';
import { StorageService } from './storage.service';
import { CreateStorageDto } from './dto/create-storage.dto';
import { UpdateStorageDto } from './dto/update-storage.dto';
import { UseInterceptors } from '@nestjs/common';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from 'src/jwt-auth.guard';
import { UnitsService } from './units.service';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { CreateUnitDto, UnitStatusDto } from './dto/create-unit.dto';
import { Express } from 'express';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UpdateUnitDto } from './dto/update-unit.dto';
import { CreateServiceDto } from './dto/create-service.dto';
import { CreateVolumeDto } from './dto/create-volume.dto';

@ApiTags('storage')
@Controller('storage')
export class StorageController {
  constructor(
    private readonly storageService: StorageService,
    private readonly unitsService: UnitsService,
  ) {}

  @ApiOperation({ summary: 'Get all services' })
  @ApiResponse({ status: 200, description: 'Returns all services.' })
  @Get('services')
  findAllServices() {
    return this.storageService.findAllServices();
  }

  @ApiOperation({ summary: 'Get total number of units' })
  @ApiResponse({
    status: 200,
    description: 'Returns the total number of storage units.',
  })
  @ApiBearerAuth()
  @Get('units/count')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  getTotalUnits() {
    return this.unitsService.getTotalUnits();
  }

  // @ApiOperation({ summary: 'Find storage centers by filter' })
  // @ApiBody({
  //   description: 'Filter options for city name, postal code, or address',
  // })
  // @ApiResponse({
  //   status: 200,
  //   description: 'Returns matching storage centers.',
  // })
  // @Post('search')
  // findStorageCenterByCityNameOrPostalCodeOrAddress(@Body() filter: any) {
  //   return this.storageService.findStorageCenterByCityNameOrPostalCodeOrAddress(
  //     filter,
  //   );
  // }

  @ApiOperation({ summary: 'Search storage centers by query string' })
  @ApiQuery({ name: 'query', description: 'Search query string' })
  @ApiQuery({
    name: 'page',
    description: 'Page number (starts from 1)',
    required: false,
    type: Number,
  })
  @ApiQuery({
    name: 'limit',
    description: 'Number of items per page',
    required: false,
    type: Number,
  })
  @ApiQuery({
    name: 'minPrice',
    description: 'Minimum price filter',
    required: false,
    type: Number,
  })
  @ApiQuery({
    name: 'maxPrice',
    description: 'Maximum price filter',
    required: false,
    type: Number,
  })
  @ApiQuery({
    name: 'minSize',
    description: 'Minimum unit size filter',
    required: false,
    type: Number,
  })
  @ApiQuery({
    name: 'maxSize',
    description: 'Maximum unit size filter',
    required: false,
    type: Number,
  })
  @ApiResponse({
    status: 200,
    description: 'Returns matching storage centers with pagination.',
    schema: {
      properties: {
        data: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'number' },
              name: { type: 'string' },
              description: { type: 'string' },
              address: { type: 'string' },
              city: { type: 'string' },
              postalCode: { type: 'string' },
              lat: { type: 'number' },
              lng: { type: 'number' },
              units: { type: 'array', items: { type: 'object' } },
              services: { type: 'array', items: { type: 'object' } },
              bookings: { type: 'array', items: { type: 'object' } },
            },
          },
        },
        meta: {
          type: 'object',
          properties: {
            total: { type: 'number', description: 'Total number of items' },
            page: { type: 'number', description: 'Current page number' },
            limit: { type: 'number', description: 'Items per page' },
            totalPages: {
              type: 'number',
              description: 'Total number of pages',
            },
          },
        },
      },
    },
  })
  @ApiResponse({ status: 404, description: 'No storage centers found.' })
  @ApiQuery({
    name: 'showUnavailable',
    type: Boolean,
    required: false,
    description:
      'Show unavailable storage centers too (defaults to only showing available)',
  })
  @Get('search')
  searchStorageCenters(
    @Query('query') query: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('minSize') minSize?: string,
    @Query('maxSize') maxSize?: string,
    @Query('showUnavailable') showUnavailable?: string,
  ) {
    const pageNumber = page ? parseInt(page, 10) : 1;
    const pageSize = limit ? parseInt(limit, 10) : 10;
    const minPriceValue = minPrice ? parseFloat(minPrice) : undefined;
    const maxPriceValue = maxPrice ? parseFloat(maxPrice) : undefined;
    const minSizeValue = minSize ? parseFloat(minSize) : undefined;
    const maxSizeValue = maxSize ? parseFloat(maxSize) : undefined;
    // Default to only showing available centers unless explicitly set to true
    const includeUnavailable = showUnavailable === 'true';

    return this.storageService.findStorageCenterByCityNameOrPostalCodeOrAddress(
      query,
      pageNumber,
      pageSize,
      minPriceValue,
      maxPriceValue,
      minSizeValue,
      maxSizeValue,
      includeUnavailable,
    );
  }

  @ApiOperation({ summary: 'Create a new storage center' })
  @ApiResponse({
    status: 201,
    description: 'The storage center has been successfully created.',
  })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiBearerAuth()
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  create(@Body() createStorageDto: CreateStorageDto) {
    return this.storageService.create(createStorageDto);
  }

  @ApiOperation({ summary: 'Get all storage units' })
  @ApiResponse({ status: 200, description: 'Returns all storage units.' })
  @Get('units')
  findAllUnits() {
    return this.unitsService.findAll();
  }

  @ApiOperation({ summary: 'Get total number of storage centers' })
  @ApiResponse({
    status: 200,
    description: 'Returns the total number of storage centers.',
  })
  @ApiQuery({
    name: 'onlyAvailable',
    type: Boolean,
    required: false,
    description: 'Count only available storage centers',
  })
  @ApiBearerAuth()
  @Get('count')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  getTotalStorageCenters(@Query('onlyAvailable') onlyAvailable?: string) {
    // Default to true for client-facing operations (count only available)
    // For admin/manager, they might want to see all
    const showOnlyAvailable = onlyAvailable !== 'true';
    return this.storageService.getTotalStorageCenters(showOnlyAvailable);
  }

  @ApiOperation({ summary: 'Create a new storage unit' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'Unit data with images',
    type: CreateUnitDto,
  })
  @ApiResponse({
    status: 201,
    description: 'The unit has been successfully created.',
  })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiBearerAuth()
  // @UseInterceptors(FileFieldsInterceptor([{ name: 'images', maxCount: 5 }]))
  @Post('units')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  @UseInterceptors(
    FilesInterceptor('images', 3, {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, callback) => {
          const uniqueSuffix =
            Date.now() + '-' + Math.round(Math.random() * 1e9);
          const ext = extname(file.originalname);
          const filename = `${uniqueSuffix}${ext}`;
          callback(null, filename);
        },
      }),
    }),
  )
  async createUnit(
    @UploadedFiles() files: Express.Multer.File[],
    @Body() createUnitDto: CreateUnitDto,
  ) {
    const imagePaths = files?.map((file) => `/uploads/${file.filename}`) || [];

    return this.unitsService.create(createUnitDto, imagePaths);
  }

  @ApiOperation({ summary: 'Get all storage centers' })
  @ApiResponse({ status: 200, description: 'Returns all storage centers.' })
  @ApiQuery({
    name: 'onlyAvailable',
    type: Boolean,
    required: false,
    description: 'Filter to only show available storage centers',
  })
  @Get()
  findAllStorage(@Query('onlyAvailable') onlyAvailable?: string) {
    const showOnlyAvailable = onlyAvailable !== 'false'; // Default to true (only available)
    return this.storageService.findAll(showOnlyAvailable);
  }

  @ApiOperation({ summary: 'Get all available storage centers for clients' })
  @ApiResponse({
    status: 200,
    description: 'Returns all available storage centers.',
  })
  @Get('available')
  findAllAvailableStorage() {
    // Always filter to only show available storage centers for client-facing endpoint
    return this.storageService.findAll(true);
  }

  @ApiOperation({ summary: 'Update a storage unit' })
  @ApiParam({ name: 'id', description: 'Storage unit ID' })
  @ApiResponse({
    status: 200,
    description: 'The storage unit has been successfully updated.',
  })
  @ApiResponse({ status: 404, description: 'Storage unit not found.' })
  @ApiBearerAuth()
  @Patch('units/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  @UseInterceptors(
    FilesInterceptor('images', 3, {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, callback) => {
          const uniqueSuffix =
            Date.now() + '-' + Math.round(Math.random() * 1e9);
          const ext = extname(file.originalname);
          const filename = `${uniqueSuffix}${ext}`;
          callback(null, filename);
        },
      }),
    }),
  )
  updateUnit(
    @Param('id') id: string,
    @UploadedFiles() files: Express.Multer.File[],
    @Body() updateUnitDto: UpdateUnitDto,
  ) {
    const imagePaths = files?.map((file) => `/uploads/${file.filename}`) || [];

    return this.unitsService.update(+id, updateUnitDto, imagePaths);
  }

  @ApiOperation({ summary: 'Hide a storage unit' })
  @ApiParam({ name: 'id', description: 'Storage unit ID' })
  @ApiResponse({
    status: 200,
    description: 'The storage unit has been successfully hidden.',
  })
  @ApiResponse({ status: 404, description: 'Storage unit not found.' })
  @ApiBearerAuth()
  @Patch('units/:id/hide')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  hideUnit(@Param('id') id: string) {
    return this.unitsService.hideUnit(+id);
  }

  @ApiOperation({ summary: 'Get all storage centers' })
  @ApiResponse({ status: 200, description: 'Returns all storage centers.' })
  @ApiQuery({
    name: 'onlyAvailable',
    type: Boolean,
    required: false,
    description: 'Filter to only show available storage centers',
  })
  @Get('centers')
  findAll(@Query('onlyAvailable') onlyAvailable?: string) {
    const showOnlyAvailable = onlyAvailable !== 'false'; // Default to true (only available)
    return this.storageService.findAll(showOnlyAvailable);
  }

  @ApiOperation({ summary: 'Get a storage center by id' })
  @ApiParam({ name: 'id', description: 'Storage center ID' })
  @ApiResponse({ status: 200, description: 'Returns the storage center.' })
  @ApiResponse({ status: 404, description: 'Storage center not found.' })
  @ApiQuery({
    name: 'checkAvailability',
    type: Boolean,
    required: false,
    description: 'Check if the storage center is available',
  })
  @Get(':id') //minprice maxprice minvolume maxvolume available
  findOne(
    @Param('id') id: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('minSize') minSize?: string,
    @Query('maxSize') maxSize?: string,
    @Query('available') available?: boolean,
    @Query('checkAvailability') checkAvailability?: string,
  ) {
    const pageNumber = page ? parseInt(page, 10) : 1;
    const pageSize = limit ? parseInt(limit, 10) : 10;
    const minPriceValue = minPrice ? parseFloat(minPrice) : undefined;
    const maxPriceValue = maxPrice ? parseFloat(maxPrice) : undefined;
    const minSizeValue = minSize ? parseFloat(minSize) : undefined;
    const maxSizeValue = maxSize ? parseFloat(maxSize) : undefined;
    const availableValue = available ? available === true : undefined;
    const shouldCheckAvailability = checkAvailability !== 'false'; // Default to true

    return this.storageService.findStorageCenterByIdWithFilteredUnits(
      +id,
      pageNumber,
      pageSize,
      minPriceValue,
      maxPriceValue,
      minSizeValue,
      maxSizeValue,
      availableValue,
      shouldCheckAvailability,
    );
  }

  @ApiOperation({ summary: 'Update a storage center' })
  @ApiParam({ name: 'id', description: 'Storage center ID' })
  @ApiResponse({
    status: 200,
    description: 'The storage center has been successfully updated.',
  })
  @ApiResponse({ status: 404, description: 'Storage center not found.' })
  @ApiBearerAuth()
  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  update(@Param('id') id: string, @Body() updateStorageDto: UpdateStorageDto) {
    return this.storageService.update(+id, updateStorageDto);
  }

  @ApiOperation({ summary: 'Hide a storage center' })
  @ApiParam({ name: 'id', description: 'Storage center ID' })
  @ApiResponse({
    status: 200,
    description: 'The storage center has been successfully hidden.',
  })
  @ApiResponse({ status: 404, description: 'Storage center not found.' })
  @ApiBearerAuth()
  @Patch(':id/hide')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  hideStorageCenter(@Param('id') id: string) {
    return this.storageService.hideStorageCenter(+id);
  }

  @ApiOperation({ summary: 'Get storage units with filters' })
  @ApiQuery({
    name: 'minPrice',
    description: 'Minimum price filter',
    required: false,
    type: Number,
  })
  @ApiQuery({
    name: 'maxPrice',
    description: 'Maximum price filter',
    required: false,
    type: Number,
  })
  @ApiQuery({
    name: 'minVolume',
    description: 'Minimum volume filter',
    required: false,
    type: Number,
  })
  @ApiQuery({
    name: 'maxVolume',
    description: 'Maximum volume filter',
    required: false,
    type: Number,
  })
  @ApiQuery({
    name: 'available',
    description: 'Availability filter',
    required: false,
    type: Boolean,
  })
  @ApiResponse({ status: 200, description: 'Returns filtered storage units.' })
  @Get('units/filter')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  getFilteredUnits(
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('minVolume') minVolume?: string,
    @Query('maxVolume') maxVolume?: string,
    @Query('available') available?: string,
    @Query('storageCenterId') id?: string,
    @Query('volume') volumeId?: string,
  ) {
    const minPriceValue = minPrice ? parseFloat(minPrice) : undefined;
    const maxPriceValue = maxPrice ? parseFloat(maxPrice) : undefined;
    const minVolumeValue = minVolume ? parseFloat(minVolume) : undefined;
    const maxVolumeValue = maxVolume ? parseFloat(maxVolume) : undefined;
    const availableValue = available ? available === 'true' : undefined;
    const volumeIdValue = volumeId ? parseInt(volumeId) : undefined;
    const centerid = id ? parseInt(id) : undefined;

    return this.unitsService.getFilteredUnits(
      minPriceValue,
      maxPriceValue,
      minVolumeValue,
      maxVolumeValue,
      availableValue,
      centerid,
      volumeIdValue,
    );
  }

  @ApiOperation({ summary: 'Get a storage unit by id' })
  @ApiParam({ name: 'id', description: 'Storage unit ID' })
  @ApiResponse({ status: 200, description: 'Returns the storage unit.' })
  @ApiResponse({ status: 404, description: 'Storage unit not found.' })
  @Get('units/:id')
  findOneUnit(@Param('id') id: string) {
    return this.unitsService.findOne(+id);
  }

  //update unit status
  @ApiOperation({ summary: 'Update a storage unit status' })
  @ApiParam({ name: 'id', description: 'Storage unit ID' })
  @ApiResponse({
    status: 200,
    description: 'The storage unit status has been successfully updated.',
  })
  @ApiResponse({ status: 404, description: 'Storage unit not found.' })
  @ApiBody({
    description: 'Unit status data',
    type: UnitStatusDto,
  })
  @ApiBearerAuth()
  @Patch('units/:id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  updateUnitStatus(@Param('id') id: string, @Body() updateUnitDto: any) {
    const status = updateUnitDto.available;
    return this.unitsService.updateUnitStatus(+id, status);
  }

  //create service
  @ApiOperation({ summary: 'Create a new service' })
  @ApiResponse({
    status: 201,
    description: 'The service has been successfully created.',
  })
  @ApiBody({
    description: 'Service data',
    type: CreateServiceDto,
  })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiBearerAuth()
  @Post('services')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  createService(@Body() createServiceDto: any) {
    return this.storageService.createService(createServiceDto);
  }

  @ApiOperation({ summary: 'Update a service' })
  @ApiParam({ name: 'id', description: 'Service ID' })
  @ApiResponse({
    status: 200,
    description: 'The service has been successfully updated.',
  })
  @ApiResponse({ status: 404, description: 'Service not found.' })
  @ApiBearerAuth()
  @Patch('services/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  updateService(@Param('id') id: string, @Body() updateServiceDto: any) {
    return this.storageService.updateService(+id, updateServiceDto);
  }
  @ApiOperation({ summary: 'Delete a service' })
  @ApiParam({ name: 'id', description: 'Service ID' })
  @ApiResponse({
    status: 200,
    description: 'The service has been successfully deleted.',
  })
  @ApiResponse({ status: 404, description: 'Service not found.' })
  @ApiBearerAuth()
  @Delete('services/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  removeService(@Param('id') id: string) {
    return this.storageService.removeService(+id);
  }

  @ApiOperation({ summary: 'Get a service by id' })
  @ApiParam({ name: 'id', description: 'Service ID' })
  @ApiResponse({ status: 200, description: 'Returns the service.' })
  @ApiResponse({ status: 404, description: 'Service not found.' })
  @Get('services/:id')
  findOneService(@Param('id') id: string) {
    return this.storageService.findOneService(+id);
  }

  //create volume
  @ApiOperation({ summary: 'Create a new volume' })
  @ApiResponse({
    status: 201,
    description: 'The volume has been successfully created.',
  })
  @ApiBody({
    description: 'Volume data',
    type: CreateVolumeDto,
  })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiBearerAuth()
  @Post('volumes')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  createVolume(@Body() createVolumeDto: CreateVolumeDto) {
    return this.storageService.createVolume(createVolumeDto.value);
  }
  @ApiOperation({ summary: 'Update a volume' })
  @ApiParam({ name: 'id', description: 'Volume ID' })
  @ApiResponse({
    status: 200,
    description: 'The volume has been successfully updated.',
  })
  @ApiResponse({ status: 404, description: 'Volume not found.' })
  @ApiBearerAuth()
  @Patch('volumes/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  updateVolume(@Param('id') id: string, @Body() updateVolumeDto: any) {
    const value = updateVolumeDto.value;
    return this.storageService.updateVolume(+id, value);
  }

  @ApiOperation({ summary: 'Delete a volume' })
  @ApiParam({ name: 'id', description: 'Volume ID' })
  @ApiResponse({
    status: 200,
    description: 'The volume has been successfully deleted.',
  })
  @ApiResponse({ status: 404, description: 'Volume not found.' })
  @ApiBearerAuth()
  @Delete('volumes/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  removeVolume(@Param('id') id: string) {
    return this.storageService.removeVolume(+id);
  }

  @ApiOperation({ summary: 'Get all volumes' })
  @ApiResponse({ status: 200, description: 'Returns all volumes.' })
  @Get('volumes/all')
  findAllVolumes() {
    return this.storageService.findAllVolumes();
  }

  @ApiOperation({ summary: 'Get a volume by id' })
  @ApiParam({ name: 'id', description: 'Volume ID' })
  @ApiResponse({ status: 200, description: 'Returns the volume.' })
  @ApiResponse({ status: 404, description: 'Volume not found.' })
  @Get('volumes/:id')
  findOneVolume(@Param('id') id: string) {
    return this.storageService.findOneVolume(+id);
  }

  @ApiOperation({ summary: 'Get total number of volumes' })
  @ApiResponse({
    status: 200,
    description: 'Returns the total number of volumes.',
  })
  @ApiBearerAuth()
  @Get('volumes/count')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MANAGER)
  getTotalVolumes() {
    return this.storageService.getTotalVolumes();
  }
}
