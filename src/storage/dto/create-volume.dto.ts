import { IsNotEmpty, IsNumber } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateVolumeDto {
  //price
  @ApiProperty({
    example: 100,
    description: 'Price of the service',
  })
  @IsNumber()
  @IsNotEmpty()
  value: number;
}
