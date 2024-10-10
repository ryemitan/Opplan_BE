import { Module } from '@nestjs/common';
import { PdfService } from '@modules/pdf/pdf.service';
import { PdfController } from '@modules/pdf/pdf.controller';

@Module({
  providers: [PdfService],
  controllers: [PdfController],
})
export class PdfModule {}
