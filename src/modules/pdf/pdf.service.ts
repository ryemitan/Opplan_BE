import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { FileService } from '@modules/file/file.service';
import { GeneratePdfDto } from '@modules/pdf/dto/generate-pdf.dto';
import { IGeneratePdfData } from '@modules/pdf/interfaces/generate-pdf-data.interface';
import { PDF_ERROR_VOCABULARY } from '@common/error-vocabularies/pdf.error.vocabulary';
import { SqsService } from '@modules/sqs/sqs.service';
import { AppConfigService } from '@modules/app-config/app-config.service';
import * as dayjs from 'dayjs';
import { AWS_REGION } from '@common/constanst/constants';
import { GenerateImageDto } from '@modules/dashboard/dto/generate-image.dto';

@Injectable()
export class PdfService {
  constructor(
    private readonly fileService: FileService,
    private readonly appConfigService: AppConfigService,
    private readonly sqsService: SqsService,
  ) {}

  async getImagePdfByFilename(
    filename: string,
  ): Promise<
    | { hasResponse: true; data: { url: string } }
    | { hasResponse: false; data: null }
  > {
    try {
      return this.fileService.fetchPdfFromS3(filename);
    } catch (error) {
      throw new NotFoundException(PDF_ERROR_VOCABULARY.IMAGE_NOT_FOUND);
    }
  }

  async getPdfByFilename(
    filename: string,
  ): Promise<
    | { hasResponse: true; data: { url: string } }
    | { hasResponse: false; data: null }
  > {
    try {
      return this.fileService.fetchPdfFromS3(filename);
    } catch (error) {
      throw new NotFoundException(PDF_ERROR_VOCABULARY.PDF_NOT_FOUND);
    }
  }

  async generatePDF(data: GeneratePdfDto, token: string) {
    const queueUrl = this.appConfigService.sqsPdfGenerationQueue;

    const filename = `${data.filename}-${dayjs().format('DD-MM-YYYY_HH:mm:ss')}.pdf`;
    await this.sqsService.sendMessage(
      JSON.stringify({
        ...data,
        filename,
        token,
      }),
      queueUrl,
    );
    return { fileName: filename };
  }

  async generateImagePdf(data: GenerateImageDto, token: string) {
    const queueUrl = this.appConfigService.sqsPdfGenerationQueue;

    const filename = `${data.filename}-image-${dayjs().format('DD-MM-YYYY_HH:mm:ss')}.png`;
    await this.sqsService.sendMessage(
      JSON.stringify({
        ...data,
        type: 'dashboard_image',
        filename,
        token,
      }),
      queueUrl,
    );
    return { fileName: filename };
  }
}
