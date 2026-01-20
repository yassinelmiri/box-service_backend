import { Injectable } from '@nestjs/common';
import nodeHtmlToImage from 'node-html-to-image'; // Import node-html-to-image
import * as PDFDocument from 'pdfkit'; // Keep using pdfkit
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  ClientInformation,
  ContractTerms,
  StorageInformation,
  AccessCodes,
} from './interfaces';

@Injectable()
export class StorageContractService {
  private loadTemplate(templateName: string): string {
    try {
      const templatePath = join(process.cwd(), 'templates', templateName);
      return readFileSync(templatePath, 'utf8');
    } catch (error) {
      console.error('Error loading template:', error);
      throw new Error('Failed to load template');
    }
  }

  private escapeHtml(unsafe: string | number): string {
    if (typeof unsafe !== 'string') {
      unsafe = String(unsafe);
    }
    return unsafe
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  private async generateImageFromHtml(html: string): Promise<Buffer> {
    // Renders HTML to an image buffer using puppeteer
    const imageBuffer = await nodeHtmlToImage({
      html: html.toString(),
      puppeteerArgs: {
        args: [
          '--no-sandbox', // Often required in containerized/server environments
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage', // Often required in Docker
          '--disable-gpu', // Sometimes needed
          '--lang=en-US',
        ],
      },
      // You might want to specify type and quality
      type: 'png', // or 'jpeg'
      // quality: 80, // if jpeg
    });
    return Buffer.isBuffer(imageBuffer)
      ? imageBuffer
      : Buffer.from(imageBuffer as string);
  }

  async generateContract(
    clientInfo: ClientInformation,
    contractTerms: ContractTerms,
  ): Promise<Buffer> {
    const contractHtml = this.generateContractHtml(clientInfo, contractTerms);

    const contractImageBuffer = await this.generateImageFromHtml(contractHtml);
    return new Promise((resolve, reject) => {
      // Set PDF size to roughly A4 in points (1pt = 1/72 inch)
      // A4 is 210 x 297 mm => ~ 595 x 842 pt
      const doc = new PDFDocument({
        size: 'A4', // Explicitly set size
        margins: { top: 30, bottom: 30, left: 30, right: 30 }, // Adjust margins in points
        bufferPages: true,
      });
      const buffers: Buffer[] = [];

      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => {
        resolve(Buffer.concat(buffers));
      });
      doc.on('error', (err) => {
        console.error('PDF generation error:', err);
        reject(err);
      });
      const pageContentWidth =
        doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const pageContentHeight =
        doc.page.height - doc.page.margins.top - doc.page.margins.bottom;

      doc.image(
        contractImageBuffer,
        doc.page.margins.left,
        doc.page.margins.top,
        {
          fit: [pageContentWidth, pageContentHeight],
          align: 'center',
          // valign: 'top', // PDFKit valign supports 'top', 'center', 'bottom'
        },
      );

      doc.end();
    });
  }

  private generateContractHtml(
    clientInfo: ClientInformation,
    contractTerms: ContractTerms,
  ): string {
    try {
      //read image logo from file
      const logoPath = join(process.cwd(), 'templates', 'logo.png');
      const logoBase64 = readFileSync(logoPath).toString('base64');
      const signaturePath = join(
        process.cwd(),
        'templates',
        'company_signature.png',
      );
      const signatureBase64 = readFileSync(signaturePath).toString('base64');

      let html = this.loadTemplate('contract-template.html');

      // Replace placeholders with escaped values
      const replacements = {
        logo: `data:image/png;base64,${logoBase64}`,
        companysignature: `data:image/png;base64,${signatureBase64}`,
        'clientInfo.isMonthly': clientInfo.isMonthly ? '' : 'X',
        'clientInfo.isYearly': clientInfo.isMonthly ? 'X' : '',
        'clientInfo.lastName': this.escapeHtml(clientInfo.lastName),
        'clientInfo.firstName': this.escapeHtml(clientInfo.firstName),
        'clientInfo.address': this.escapeHtml(clientInfo.address),
        'clientInfo.phone': this.escapeHtml(clientInfo.phone),
        'clientInfo.email': this.escapeHtml(clientInfo.email),
        'contractTerms.boxNumber': this.escapeHtml(contractTerms.boxNumber),
        'contractTerms.surface': this.escapeHtml(contractTerms.surface),
        'contractTerms.startDate': this.escapeHtml(contractTerms.startDate),
        'contractTerms.duration': this.escapeHtml(contractTerms.duration),
        'contractTerms.monthlyPrice': this.escapeHtml(
          contractTerms.monthlyPrice,
        ),
        'clientInfo.signature': clientInfo.signature, // Assuming already safe base64
      };

      Object.entries(replacements).forEach(([key, value]) => {
        html = html.replace(new RegExp(`{{${key}}}`, 'g'), value);
      });

      return html;
    } catch (error) {
      console.error('Error generating contract HTML:', error);
      throw new Error('Failed to generate contract HTML');
    }
  }

  private generateCodeHtml(
    storageInfo: StorageInformation,
    accessCodes: AccessCodes,
  ): string {
    let html = this.loadTemplate('code-template.html');
    const logoPath = join(process.cwd(), 'templates', 'logo.png');
    const logoBase64 = readFileSync(logoPath).toString('base64');
    const replacements = {
      logo: `data:image/png;base64,${logoBase64}`,
      'storageInfo.center': this.escapeHtml(storageInfo.center),
      'storageInfo.address': this.escapeHtml(storageInfo.address),
      'storageInfo.gpsCoordinates': this.escapeHtml(storageInfo.gpsCoordinates),
      'storageInfo.availabilityDate': this.escapeHtml(
        storageInfo.availabilityDate,
      ),
      'storageInfo.boxNumber': this.escapeHtml(storageInfo.boxNumber),
      'storageInfo.boxSize': this.escapeHtml(storageInfo.boxSize),
      'accessCodes.portal': this.escapeHtml(accessCodes.portal),
      'accessCodes.portalcenter': this.escapeHtml(accessCodes.portalcenter),
      'accessCodes.keyboxNumber': this.escapeHtml(accessCodes.keyboxNumber),
      'accessCodes.keyboxCode': this.escapeHtml(accessCodes.keyboxCode),
    };

    Object.entries(replacements).forEach(([key, value]) => {
      html = html.replace(new RegExp(`{{${key}}}`, 'g'), value);
    });

    return html;
  }

  //code generateCodeHtml
  getCodeHtml(
    storageInfo: StorageInformation,
    accessCodes: AccessCodes,
  ): string {
    return this.generateCodeHtml(storageInfo, accessCodes);
  }
}
