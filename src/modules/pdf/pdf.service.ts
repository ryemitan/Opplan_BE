import { AppConfigService } from '@modules/app-config/app-config.service';
import { Injectable, NotFoundException } from '@nestjs/common';
import { FileService } from '@modules/file/file.service';
import puppeteer from 'puppeteer';
import { GeneratePdfDto } from '@modules/pdf/dto/generate-pdf.dto';
import { ENodeEnv } from '@common/enums/node-env.enum';
import { EPdfType } from '@modules/pdf/enums/pdf-type.enum';
import { IGenerateOpPdf } from '@modules/pdf/interfaces/generate-op-pdf.interface';
import { IGeneratePdfData } from '@modules/pdf/interfaces/generate-pdf-data.interface';
import * as fs from 'node:fs';
import { merge } from 'merge-pdf-buffers';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { PDF_ERROR_VOCABULARY } from '@common/error-vocabularies/pdf.error.vocabulary';
import { IGenerateDashboardPdf } from '@modules/pdf/interfaces/generate-dashboard-pdf.interface';

@Injectable()
export class PdfService {
  constructor(
    private readonly fileService: FileService,
    private readonly config: AppConfigService,
    private readonly operationPlanRepository: OperationPlanRepository,
  ) {}

  private whiteListLinks = [
    '/v1/operation-plan/',
    '/v1/operational-plan-version/',
    '/v1/dashboard/token',
    '/v1/assessment-level',
    '/v1/progress-reporting/',
    '/v1//progress-reporting/complete/permissions/',
  ];

  async getPdfByFilename(filename: string) {
    try {
      return this.fileService.downloadPdfFromS3(filename);
    } catch (error) {
      throw new NotFoundException(PDF_ERROR_VOCABULARY.PDF_NOT_FOUND);
    }
  }

  async generatePDF(data: GeneratePdfDto, token: string) {
    try {
      let pdfBuffer: string;
      const {
        documentId,
        type,
        filename,
        isCopy,
        local_filters,
        global_filters,
      } = data;

      switch (data.type) {
        case EPdfType.OPERATIONAL_PLAN:
          pdfBuffer = await this.opPDf({ documentId, type, token, isCopy });
          break;
        case EPdfType.OPERATIONAL_PLAN_VERSION:
          pdfBuffer = await this.opPDf({ documentId, type, token });
          break;
        case EPdfType.DASHBOARD:
          pdfBuffer = await this.dashboardPdf({
            global_filters,
            local_filters,
            token,
          });
          break;
      }

      if (this.config.appEnv === ENodeEnv.LOCAL) {
        fs.writeFileSync(`${filename}.pdf`, pdfBuffer, 'base64');

        await this.operationPlanRepository.update(documentId, {
          pdfFilename: `${filename}.pdf`,
        } as unknown as OperationPlan);

        return 'PDF generated';
      } else {
        const result = await this.fileService.uploadBase64PDFToS3(
          pdfBuffer,
          filename,
        );

        await this.operationPlanRepository.update(documentId, {
          pdfFilename: result.fileName,
        } as unknown as OperationPlan);

        return result;
      }
    } catch (error) {
      throw error;
    }
  }

  async generatePDFBuffer(data: IGeneratePdfData) {
    const browser = await puppeteer.launch({
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const requestAccessed = this.whiteListLinks.some((link) =>
        request.url().includes(link),
      );
      if (requestAccessed) {
        const headers = request.headers();
        headers['Authorization'] = `Bearer ${data.token}`;
        request.continue({ headers });
      } else {
        request.continue();
      }
    });

    await page.goto(data.link);

    if (data.selector) {
      await page.waitForSelector(data.selector, {
        visible: true,
        timeout: 60000,
      });
    }

    const height = await page
      .waitForFunction('document.body.scrollHeight')
      .then((res: any) => res.jsonValue());
    await page.setViewport({ width: 1920, height, deviceScaleFactor: 1 });

    // update iframes width to 100%
    await page.evaluate(() => {
      const iframes = document.querySelectorAll('iframe');

      iframes.forEach((iframe) => {
        iframe.style.width = '100%';
        iframe.offsetWidth;
      });
    });
    await page.waitForFunction(() => {
      const iframes = document.querySelectorAll('iframe');
      return Array.from(iframes).every((iframe) => {
        return iframe.clientWidth <= window.innerWidth;
      });
    });
    // ----------------------------

    await page.waitForNetworkIdle({ idleTime: 12000, timeout: 0 });

    let buffer: Uint8Array;

    if (data.image) {
      buffer = await page.screenshot({
        type: 'png',
        fullPage: true,
      });
    } else {
      buffer = await page.pdf({
        format: 'A4',
        landscape: data.landscape,
        printBackground: true,
        margin: {
          top: '40px',
          bottom: '40px',
        },
      });
    }

    await browser.close();

    return buffer;
  }

  private async opPDf(data: IGenerateOpPdf) {
    const { type, documentId, token, isCopy } = data;
    const isPreviousVersion = type === EPdfType.OPERATIONAL_PLAN_VERSION;
    const headerLink = `${this.config.clientUrl}/operational-plans/${documentId}/pdf-generation-preview/1?isPreviousVersion=${isPreviousVersion}&isCopy=${!!isCopy}`;
    const headerBuffer = await this.generatePDFBuffer({
      token,
      link: headerLink,
      landscape: false,
      selector: '.pdf-generation-preview',
    });

    const bodyLink = `${this.config.clientUrl}/operational-plans/${documentId}/pdf-generation-preview/2?isPreviousVersion=${isPreviousVersion}&isCopy=${!!isCopy}`;
    const bodyBuffer = await this.generatePDFBuffer({
      token,
      link: bodyLink,
      landscape: true,
      selector: '.pdf-generation-preview',
    });

    const bottomLink = `${this.config.clientUrl}/operational-plans/${documentId}/pdf-generation-preview/3?isPreviousVersion=${isPreviousVersion}&isCopy=${!!isCopy}`;
    const bottomBuffer = await this.generatePDFBuffer({
      token,
      link: bottomLink,
      landscape: false,
      selector: '.pdf-generation-preview',
    });

    const merged = await merge([headerBuffer, bodyBuffer, bottomBuffer]);

    return Buffer.from(merged).toString('base64');
  }

  private async dashboardPdf(data: IGenerateDashboardPdf) {
    const { token, global_filters, local_filters } = data;
    const filters = [];

    if (global_filters) {
      filters.push(`global_filters=${global_filters}`);
    }

    if (local_filters) {
      filters.push(`local_filters=${local_filters}`);
    }

    const link =
      global_filters || local_filters
        ? `${this.config.clientUrl}/dashboard/preview-content?for=pdf&${filters.join('&')}`
        : '${this.config.clientUrl}/dashboard/preview-content?for=pdf';

    const buffer = await this.generatePDFBuffer({
      token,
      link: link,
      landscape: false,
      selector: '#dashboard-preview',
    });

    return Buffer.from(buffer).toString('base64');
  }
}
