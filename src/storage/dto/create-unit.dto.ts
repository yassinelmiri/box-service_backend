import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

export class CreateUnitDto {
  @ApiProperty({ type: Number })
  @IsNumber()
  @Transform(({ value }) => parseFloat(value))
  volume: number;

  @ApiProperty({ type: Number })
  @IsNumber()
  @Transform(({ value }) => parseFloat(value))
  pricePerMonth: number;

  @ApiProperty({ type: Boolean })
  @IsBoolean()
  @Transform(({ value }) => value === 'true') // Convert "true"/"false" strings to boolean
  available: boolean;

  @ApiProperty({ type: Number })
  @IsNumber()
  @Transform(({ value }) => parseInt(value, 10))
  storageCenterId: number;

  @ApiProperty({ type: String })
  @IsString()
  code: string;

  @ApiProperty({
    type: 'array',
    items: { type: 'string', format: 'binary' },
    description: 'Images for the storage unit',
  })
  @IsArray()
  @IsOptional()
  @ApiProperty({ type: 'array', items: { type: 'string', format: 'binary' } })
  images: Express.Multer.File[];

  //futures
  @ApiProperty({ type: 'array', items: { type: 'string' } })
  @IsArray()
  @IsOptional()
  features: string[];
}

export class UnitStatusDto {
  @ApiProperty({
    description: 'Indicates whether the unit is available',
    example: true,
  })
  available: boolean;
}
