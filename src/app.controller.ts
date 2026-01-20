import { Controller, Get, Res, Param, Query } from '@nestjs/common';
import { Response } from 'express';
import { join } from 'path';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('test-image/:unitId/:filename')
  async serveImage(
    @Res() res: Response,
    @Param('unitId') unitId: string,
    @Param('filename') filename: string,
  ) {
    const filePath = join(process.cwd(), 'assets', 'units', unitId, filename);
    return res.sendFile(filePath);
  }

  @Get('unit-image')
  getUnitImagePath(@Query('volume') volume: string): { imagePath: string } {
    let imagePath: string;
    const volumeNum = parseFloat(volume);

    // Map volume ranges to appropriate images
    if (volumeNum <= 6) {
      // Small units (e.g., 5x5x4)
      imagePath = '/assets/units/10/STU_5x5x4-600x338.jpg';
    } else if (volumeNum <= 15) {
      // Medium-small units (e.g., 5x10)
      imagePath = '/assets/units/10/STU_5x10-600x338.jpg';
    } else if (volumeNum <= 30) {
      // Medium units (e.g., 10x10)
      imagePath = '/assets/units/10/STU_10x10-600x338.jpg';
    } else if (volumeNum <= 60) {
      // Medium-large units (e.g., 10x15)
      imagePath = '/assets/units/10/STU_10x15-600x338.jpg';
    } else if (volumeNum <= 100) {
      // Large units (e.g., 10x20)
      imagePath = '/assets/units/10/STU_10x20-600x338.jpg';
    } else if (volumeNum <= 150) {
      // Extra large units (e.g., 10x25)
      imagePath = '/assets/units/10/STU_10x25-600x338.jpg';
    } else {
      // Jumbo units (e.g., 12x30)
      imagePath = '/assets/units/10/STU_12x30-600x338.jpg';
    }

    return { imagePath };
  }
}
