// excel.controller.ts
import { Controller, Get, Param, Res } from '@nestjs/common';
import { Response } from 'express';
import { ExcelService } from './excel.service';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';

@ApiTags('Excel Export')
@Controller('excel')
export class ExcelController {
  constructor(private readonly excelService: ExcelService) {}

  @Get('export')
  @ApiOperation({ summary: 'Export all database data to Excel' })
  @ApiResponse({ status: 200, description: 'Excel file with all data' })
  @ApiResponse({ status: 500, description: 'Server error' })
  async exportAllData(@Res() res: Response): Promise<void> {
    return this.excelService.exportAllData(res);
  }

  @Get('export/:model')
  @ApiOperation({ summary: 'Export specific model data to Excel' })
  @ApiParam({ name: 'model', description: 'Database model name' })
  @ApiResponse({ status: 200, description: 'Excel file with model data' })
  @ApiResponse({ status: 400, description: 'Invalid model name' })
  @ApiResponse({ status: 500, description: 'Server error' })
  async exportModelData(
    @Param('model') model: string,
    @Res() res: Response,
  ): Promise<void> {
    return this.excelService.exportModelData(model, res);
  }
}
