import { IsNotEmpty, IsNumber, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateServiceDto {
  @ApiProperty({
    example: 'Cleaning Service',
    description: 'Name of the service',
  })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    example: 'Detailed cleaning of the unit',
    description: 'Description of the service',
  })
  @IsString()
  description?: string;

  //price
  @ApiProperty({
    example: 100,
    description: 'Price of the service',
  })
  @IsNumber()
  @IsNotEmpty()
  price: number;
}
