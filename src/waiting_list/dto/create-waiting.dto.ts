import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsISO8601, IsNotEmpty, IsString } from 'class-validator';

export class CreateWaitingDto {
  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiProperty()
  @IsNotEmpty()
  phone: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsISO8601(
    { strict: true },
    { message: 'Start date must be a valid ISO 8601 date string' },
  )
  startDate: string; // Change to string

  // @ApiProperty()
  // @IsNotEmpty()
  // @IsISO8601(
  //   { strict: true },
  //   { message: 'End date must be a valid ISO 8601 date string' },
  // )
  // endDate: string;

  @ApiProperty()
  @IsNotEmpty()
  unitId: number;
}
