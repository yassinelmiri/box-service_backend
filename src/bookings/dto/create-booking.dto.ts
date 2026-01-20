import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsPositive,
  IsString,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateBookingDto {
  // @ApiProperty({ example: 1, description: 'User ID', type: Number })
  // @IsInt()
  // @IsPositive()
  // userId: number;

  @ApiProperty({ example: 1, description: 'Storage unit ID', type: Number })
  @IsInt()
  @IsPositive()
  unitId: number;

  @ApiProperty({
    example: '2023-12-01T00:00:00.000Z',
    description: 'Start date of the booking',
    type: Date,
  })
  @IsNotEmpty()
  startDate: Date;

  @ApiProperty({
    example: 3,
    description: 'Duration of the booking in months',
    type: Number,
  })
  @IsInt()
  @IsPositive()
  durationMonths: number;

  // Customer info
  @ApiProperty({ example: 'John', description: 'First name', type: String })
  @IsNotEmpty()
  @IsString()
  firstName: string; // Fixed typo from "fistName" to "firstName"

  @ApiProperty({ example: 'Doe', description: 'Last name', type: String })
  @IsNotEmpty()
  @IsString()
  lastName: string;

  @ApiProperty({
    example: 'user@gmail.com',
    description: 'Email',
    type: String,
  })
  @IsNotEmpty()
  @IsString()
  email: string;

  @ApiProperty({
    example: '123456789',
    description: 'Phone number',
    type: String,
  })
  @IsNotEmpty()
  @IsString()
  phone: string;

  @ApiProperty({
    example: '123 Main St',
    description: 'Address',
    type: String,
  })
  @IsNotEmpty()
  @IsString()
  address: string;

  @ApiProperty({ example: 'Apt 1', description: 'Apartment', type: String })
  @IsNotEmpty()
  @IsString()
  city: string;

  @ApiProperty({ example: 'CA', description: 'State', type: String })
  // @IsNotEmpty()
  @IsString()
  country: string;

  @ApiProperty({ example: '12345', description: 'Postal code', type: String })
  @IsNotEmpty()
  @IsString()
  postalCode: string;

  //array of services
  @ApiProperty({
    example: [1, 2],
    description: 'Array of service IDs',
    type: [Number],
  })
  @IsInt({ each: true })
  @IsPositive({ each: true })
  serviceIds: number[];

  //boolean for monthly payment
  @ApiProperty({
    example: true,
    description: 'Monthly payment option',
    type: Boolean,
  })
  @IsNotEmpty()
  @IsBoolean()
  monthlyPayment: boolean;
}
