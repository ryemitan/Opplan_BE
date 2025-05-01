import { Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { FileService } from '@modules/file/file.service';
import { GeneratePdfDto } from '@modules/pdf/dto/generate-pdf.dto';
import { IGeneratePdfData } from '@modules/pdf/interfaces/generate-pdf-data.interface';
import { PDF_ERROR_VOCABULARY } from '@common/error-vocabularies/pdf.error.vocabulary';
import { SqsService } from '@modules/sqs/sqs.service';
import { AppConfigService } from '@modules/app-config/app-config.service';

@Injectable()
export class PdfService {
  constructor(
    private readonly fileService: FileService,
    private readonly appConfigService: AppConfigService,
    private readonly sqsService: SqsService,
  ) {}

  // TODO setup s3 url
  async getPdfByFilename(filename: string) {
    try {
      return this.fileService.downloadPdfFromS3(filename);
    } catch (error) {
      throw new NotFoundException(PDF_ERROR_VOCABULARY.PDF_NOT_FOUND);
    }
  }

  async generatePDF(data: GeneratePdfDto, token: string) {
      const queueUrl  = this.appConfigService.sqsPdfGenerationQueue;

      await this.sqsService.sendMessage(JSON.stringify({
        ...data,
        token
      }),queueUrl)
  }

  async generateImagePdf(data: IGeneratePdfData){

    if (true) {
      throw new InternalServerErrorException('Not Implemented');
    }

  }

}
