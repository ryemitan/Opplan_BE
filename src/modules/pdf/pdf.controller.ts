import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { Response } from 'express';
import { OperationPlanPermissionEntity } from '@common/permissions/entities';
import { PdfService } from '@modules/pdf/pdf.service';
import { GeneratePdfDto } from '@modules/pdf/dto/generate-pdf.dto';

@ApiTags('PDF')
@Controller('pdf')
export class PdfController {
  constructor(protected readonly pdfService: PdfService) {}

  @Get('generate')
  @CheckPermission(
    EPermissionAction.GENERATE_OP_PLAN_PDF,
    OperationPlanPermissionEntity,
  )
  async generatePDF(@Query() data: GeneratePdfDto, @Res() res: Response) {
    return this.pdfService.getPdf(data, res);
  }
}
