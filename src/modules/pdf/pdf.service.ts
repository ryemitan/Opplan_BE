import { AppConfigService } from '@modules/app-config/app-config.service';
import { Injectable } from '@nestjs/common';
import { FileService } from '@modules/file/file.service';
import puppeteer from 'puppeteer';
import { GeneratePdfDto } from '@modules/pdf/dto/generate-pdf.dto';
import { Response } from 'express';
import { ENodeEnv } from '@common/enums/node-env.enum';
import { EPdfType } from '@modules/pdf/enums/pdf-type.enum';

@Injectable()
export class PdfService {
  constructor(
    private readonly fileService: FileService,
    private readonly config: AppConfigService,
  ) {}

  async getPdf(data: GeneratePdfDto, token: string, res: Response) {
    if (this.config.appEnv !== ENodeEnv.LOCAL) {
      return this.generatePDF(data, token);
    } else {
      return res.send();
    }
  }

  private async generatePDF(data: GeneratePdfDto, token: string) {
    try {
      const browser = await puppeteer.launch({
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
      const page = await browser.newPage();
      await page.setRequestInterception(true);
      page.on('request', (request) => {
        if (
          request.url().includes('/v1/operation-plan/') ||
          request.url().includes('/v1/operational-plan-version/')
        ) {
          const headers = request.headers();
          headers['Authorization'] = `Bearer ${token}`;
          request.continue({ headers });
        } else {
          request.continue();
        }
      });

      const clientUrl = this.config.clientUrl;
      const { type, documentId, filename } = data;

      switch (type) {
        case EPdfType.OPERATIONAL_PLAN:
          await page.goto(
            `${clientUrl}/operational-plans/${documentId}/pdf-generation-preview?type=${type}`,
            {
              waitUntil: 'networkidle2',
            },
          );
          break;
        case EPdfType.OPERATIONAL_PLAN_VERSION:
          await page.goto(
            `${clientUrl}/operational-plans/${documentId}/pdf-generation-preview?type=${type}`,
            {
              waitUntil: 'networkidle2',
            },
          );
          break;
        case EPdfType.DASHBOARD:
          await page.goto('', {
            waitUntil: 'networkidle2',
          });
          break;
      }

      const pdfBuffer = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: {
          top: '40px',
          bottom: '40px',
        },
      });

      await browser.close();

      const pdfBase64 = Buffer.from(pdfBuffer).toString('base64');
      return this.fileService.uploadBase64PDFToS3(pdfBase64, filename);
    } catch (error) {
      throw error;
    }
  }
}
