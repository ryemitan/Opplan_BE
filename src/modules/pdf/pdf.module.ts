import { Module } from '@nestjs/common';
import { PdfService } from '@modules/pdf/pdf.service';
import { PdfController } from '@modules/pdf/pdf.controller';
import { FileModule } from '@modules/file/file.module';
import { UserModule } from '@modules/user/user.module';

@Module({
  imports: [FileModule, UserModule],
  providers: [PdfService],
  controllers: [PdfController],
  exports: [PdfService],
})
export class PdfModule {}
