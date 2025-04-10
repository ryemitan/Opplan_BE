import { Controller, Get, MethodNotAllowedException, Query, Res } from "@nestjs/common";
import { ApiTags } from '@nestjs/swagger';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { OperationPlanPermissionEntity } from '@common/permissions/entities';
import { PdfService } from '@modules/pdf/pdf.service';
import { GeneratePdfDto } from '@modules/pdf/dto/generate-pdf.dto';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { Response } from 'express';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { ENodeEnv } from '@common/enums/node-env.enum';
import { GetPdfDto } from '@modules/pdf/dto/get-pdf.dto';

@ApiTags('PDF')
@Controller('pdf')
export class PdfController {
  constructor(
    protected readonly pdfService: PdfService,
    protected readonly appConfigService: AppConfigService,
  ) {}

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
    throw new MethodNotAllowedException('disabled due stability issue');
    // const result = await this.pdfService.generatePDF(data, user.token);
    //
    // if (typeof result === 'string') {
    //   return res.json(result);
    // }
    //
    // res.header('Content-Type', 'application/pdf');
    // res.header(
    //   'Content-Disposition',
    //   `attachment; filename=${result.fileName}`,
    // );
    //
    // result.stream.pipe(res);
  }

  @Get('get')
  @CheckPermission(
    EPermissionAction.GENERATE_OP_PLAN_PDF,
    OperationPlanPermissionEntity,
  )
  async getPDF(@Query() data: GetPdfDto, @Res() res: Response) {
    if (this.appConfigService.appEnv !== ENodeEnv.LOCAL) {
      const { stream, fileName } = await this.pdfService.getPdfByFilename(
        data.filename,
      );

      res.header('Content-Type', 'application/pdf');
      res.header('Content-Disposition', `attachment; filename=${fileName}`);

      stream.pipe(res);
    } else {
      res.send();
    }
  }
}
