// excel.service.ts
import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { Response } from 'express';
// Adjust path as needed
import * as ExcelJS from 'exceljs';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class ExcelService {
  constructor(private readonly prisma: PrismaClient) {}

  // Helper method to add data to worksheet
  private addDataToWorksheet(
    worksheet: ExcelJS.Worksheet,
    data: any[],
    startRow = 1,
  ): number {
    // Add headers if data exists
    if (data.length > 0) {
      const headers = Object.keys(data[0]);
      headers.forEach((header, colIndex) => {
        worksheet.getCell(startRow, colIndex + 1).value = header;
        worksheet.getCell(startRow, colIndex + 1).font = { bold: true };
      });

      // Add data rows
      data.forEach((row, rowIndex) => {
        Object.values(row).forEach((value, colIndex) => {
          // Convert the value to an acceptable Excel cell value type
          let cellValue: string | number | boolean | Date | null = null;

          if (value === null || value === undefined) {
            cellValue = null;
          } else if (value instanceof Date) {
            cellValue = value;
          } else if (typeof value === 'object') {
            cellValue = JSON.stringify(value);
          } else if (
            typeof value === 'string' ||
            typeof value === 'number' ||
            typeof value === 'boolean'
          ) {
            cellValue = value;
          } else {
            cellValue = String(value);
          }

          worksheet.getCell(startRow + rowIndex + 1, colIndex + 1).value =
            cellValue;
        });
      });
    }

    return startRow + data.length + (data.length > 0 ? 1 : 0);
  }

  // Export all data to Excel
  async exportAllData(res: Response): Promise<void> {
    try {
      // Fetch data from all models
      const [
        users,
        customers,
        storageCenters,
        units,
        bookings,
        services,
        bookingServices,
        // leads,
        // communications,
        // tasks,
        // invoices,
        waitingList,
      ] = await Promise.all([
        this.prisma.user.findMany(),
        this.prisma.customer.findMany(),
        this.prisma.storageCenter.findMany(),
        this.prisma.unit.findMany(),
        this.prisma.booking.findMany(),
        this.prisma.service.findMany(),
        this.prisma.bookingService.findMany(),
        // this.prisma.lead.findMany(),
        // this.prisma.communication.findMany(),
        // this.prisma.task.findMany(),
        // this.prisma.invoice.findMany(),
        this.prisma.waitingList.findMany(),
      ]);

      // Create workbook and worksheets
      const workbook = new ExcelJS.Workbook();
      const worksheets = {
        Users: workbook.addWorksheet('Users'),
        Customers: workbook.addWorksheet('Customers'),
        StorageCenters: workbook.addWorksheet('StorageCenters'),
        Units: workbook.addWorksheet('Units'),
        Bookings: workbook.addWorksheet('Bookings'),
        Services: workbook.addWorksheet('Services'),
        BookingServices: workbook.addWorksheet('BookingServices'),
        // Leads: workbook.addWorksheet('Leads'),
        // Communications: workbook.addWorksheet('Communications'),
        // Tasks: workbook.addWorksheet('Tasks'),
        // Invoices: workbook.addWorksheet('Invoices'),
        WaitingList: workbook.addWorksheet('WaitingList'),
      };

      // Add data to worksheets
      this.addDataToWorksheet(worksheets.Users, users);
      this.addDataToWorksheet(worksheets.Customers, customers);
      this.addDataToWorksheet(worksheets.StorageCenters, storageCenters);
      this.addDataToWorksheet(worksheets.Units, units);
      this.addDataToWorksheet(worksheets.Bookings, bookings);
      this.addDataToWorksheet(worksheets.Services, services);
      this.addDataToWorksheet(worksheets.BookingServices, bookingServices);
      //   this.addDataToWorksheet(worksheets.Leads, leads);
      //   this.addDataToWorksheet(worksheets.Communications, communications);
      //   this.addDataToWorksheet(worksheets.Tasks, tasks);
      //   this.addDataToWorksheet(worksheets.Invoices, invoices);
      this.addDataToWorksheet(worksheets.WaitingList, waitingList);

      // Configure response
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader(
        'Content-Disposition',
        'attachment; filename=storage_management_data.xlsx',
      );

      // Write to response
      await workbook.xlsx.write(res);
      res.end();
    } catch (error) {
      console.error('Export error:', error);
      throw new InternalServerErrorException('Failed to export data');
    }
  }

  // Export specific model data to Excel
  async exportModelData(modelName: string, res: Response): Promise<void> {
    try {
      // Convert model name to lowercase for Prisma client
      const model = modelName.charAt(0).toLowerCase() + modelName.slice(1);

      // Check if model exists in Prisma client
      if (!this.prisma[model]) {
        throw new BadRequestException(`Invalid model name: ${modelName}`);
      }

      // Fetch data for the specified model
      const data = await this.prisma[model].findMany();

      // Create workbook and worksheet
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet(modelName);

      // Add data to worksheet
      this.addDataToWorksheet(worksheet, data);

      // Configure response
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename=${model}_data.xlsx`,
      );

      // Write to response
      await workbook.xlsx.write(res);
      res.end();
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      console.error(`Export error for ${modelName}:`, error);
      throw new InternalServerErrorException(
        `Failed to export ${modelName} data`,
      );
    }
  }
}
