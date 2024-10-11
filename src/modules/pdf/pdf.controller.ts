import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { Response } from 'express';
import { OperationPlanPermissionEntity } from '@common/permissions/entities';
import { PdfService } from '@modules/pdf/pdf.service';
import { GeneratePdfDto } from '@modules/pdf/dto/generate-pdf.dto';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';

@ApiTags('PDF')
@Controller('pdf')
export class PdfController {
  constructor(protected readonly pdfService: PdfService) {}

  @Get('generate')
  @CheckPermission(
    EPermissionAction.GENERATE_OP_PLAN_PDF,
    OperationPlanPermissionEntity,
  )
  async generatePDF(
    @Query() data: GeneratePdfDto,
    @GetUser() user: User & { token: string },
    @Res() res: Response,
  ) {
    return this.pdfService.getPdf(data, user.token, res);
  }
}
