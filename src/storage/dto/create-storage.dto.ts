import { IsNotEmpty, IsNumber, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateStorageDto {
  @ApiProperty({
    example: 'Downtown Storage Center',
    description: 'Storage center name',
  })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    example: 'Modern storage facility with 24/7 access',
    description: 'Storage center description',
    required: false,
  })
  @IsString()
  description?: string;

  @ApiProperty({
    example: '123 Main Street',
    description: 'Storage center address',
  })
  @IsString()
  @IsNotEmpty()
  address: string;

  @ApiProperty({
    example: 'Paris',
    description: 'City where the storage center is located',
  })
  @IsString()
  @IsNotEmpty()
  city: string;

  @ApiProperty({
    example: 'France',
    description: 'Country where the storage center is located',
  })
  @IsString()
  @IsNotEmpty()
  country: string;

  @ApiProperty({
    example: '75001',
    description: 'Postal code of the storage center',
  })
  @IsString()
  @IsNotEmpty()
  postalCode: string;

  @ApiProperty({
    example: 48.8566,
    description: 'Latitude coordinate',
    type: Number,
  })
  @IsNumber()
  @IsNotEmpty()
  lat: number;

  @ApiProperty({
    example: 2.3522,
    description: 'Longitude coordinate',
    type: Number,
  })
  @IsNumber()
  @IsNotEmpty()
  lng: number;

  @ApiProperty({
    example: '1234',
    description: 'Access code for the storage center gate',
    required: false,
  })
  @IsString()
  codeGate?: string;
}
