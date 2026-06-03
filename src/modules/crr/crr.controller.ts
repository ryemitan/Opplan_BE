import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { CrrService } from './crr.service';
import { getCrrHierarchyTreeResponse } from '@common/response-samples/crr.response';
import { CrrPermissionEntity } from '@common/permissions/entities';
import {
  DownloadCrrGlSubheadTemplateDto,
  DownloadCrrGlSubheadVersionDto,
  getCrrHierarchyTreeDto,
} from './dto/crr.dto';
import {
  TCrrGlSubheadVersionViewMinimal,
  TCrrHierarchyTreeResponse,
} from '@common/types/crr.types';
import {
  ApiFileDownload,
  ApiFileUpload,
  ApiTemplateDownload,
} from '@common/decorators/api.csv.decorator';
import { invalidFileTypeResponse } from '@common/response-samples/common.response';
import { FileInterceptor } from '@nestjs/platform-express';
import { uploadCRRGlSubheadVersionViaCsvDto } from './dto/upload-crr-gl-subhead-version.dto';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { Response } from 'express';
import { IdDtoPG } from '@common/validation/common.dto';
import { ECrrSupportedFileTypes } from './constants/crr-supported-file-types.enum';
import { buildSpreadsheetMulterOptions } from '@common/helpers/import-files-validation';

@ApiTags('CRR')
@Controller('crr')
export class CrrController {
  constructor(protected readonly crrService: CrrService) {}

  @Get('/')
  @ApiResponse(getCrrHierarchyTreeResponse)
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.VIEW, CrrPermissionEntity)
  getCrrHierarchyTree(
    @Query() dto: getCrrHierarchyTreeDto,
  ): Promise<TCrrHierarchyTreeResponse> {
    return this.crrService.getCrrHierarchyTree(dto);
  }

  @Get('versions/template')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.CREATE, CrrPermissionEntity)
  @ApiTemplateDownload(
    'Download GL Subhead Version Template',
    'Template file successfully downloaded.',
  )
  async downloadTemplate(
    @Query() dto: DownloadCrrGlSubheadTemplateDto,
  ): Promise<StreamableFile> {
    const fileType = dto.fileType;
    const stream = await this.crrService.getImportTemplate(dto);

    const fileName =
      fileType === ECrrSupportedFileTypes.XLSX
        ? 'CRR_GL_Subhead_Version_Template.xlsx'
        : 'CRR_GL_Subhead_Version_Template.csv';

    const contentType =
      fileType === ECrrSupportedFileTypes.XLSX
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv';

    return new StreamableFile(stream, {
      type: contentType,
      disposition: `attachment; filename="${fileName}"`,
    });
  }

  @Post('versions/upload/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.CREATE, CrrPermissionEntity)
  @ApiFileUpload('Upload import file', [
    'text/csv',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ])
  @ApiOkResponse({
    description: 'All rows valid; JSON summary',
    schema: { example: { success: true, uploaded: 10 } },
  })
  @ApiUnprocessableEntityResponse({
    description:
      'Validation errors — CSV/XLSX with an "errors" column is returned',
    content: {
      'text/csv': { schema: { type: 'string', format: 'binary' } },
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiResponse(invalidFileTypeResponse)
  @UseInterceptors(
    FileInterceptor(
      'file',
      buildSpreadsheetMulterOptions({ maxFileSizeMb: 100 }),
    ),
  )
  async uploadVersionCsvFile(
    @Param() idDto: IdDtoPG,
    @UploadedFile() file: Express.Multer.File,
    @GetUser() user: User,
    @Res() res: Response,
  ): Promise<Response> {
    const processed = await this.crrService.processUpload(
      idDto.id,
      file,
      uploadCRRGlSubheadVersionViaCsvDto,
      user,
    );

    if (processed.result === 'csv-error') {
      return res
        .status(422)
        .type('text/csv')
        .setHeader(
          'Content-Disposition',
          `attachment; filename="${processed.filename}"`,
        )
        .send(processed.csv);
    }
    if (processed.result === 'xlsx-error') {
      return res
        .status(422)
        .type(
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        .setHeader(
          'Content-Disposition',
          `attachment; filename="${processed.filename}"`,
        )
        .send(processed.xlsx);
    }

    return res.json({ success: true, uploaded: processed.inserted });
  }

  @Get('versions/download/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.VIEW, CrrPermissionEntity)
  @ApiFileDownload(
    'Download GL Subhead Version as CSV/XLSX file',
    'File successfully downloaded.',
  )
  async downloadVersionFile(
    @Param() idDto: IdDtoPG,
    @Query() dto: DownloadCrrGlSubheadVersionDto,
    @GetUser() user: User,
  ): Promise<StreamableFile> {
    return await this.crrService.downloadVersion(idDto.id, dto, user);
  }

  @Delete('versions/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.DELETE, CrrPermissionEntity)
  async deleteCrrGlSubheadVersion(
    @Param() idDto: IdDtoPG,
    @GetUser() user: User,
  ): Promise<void> {
    return this.crrService.deleteCrrGlSubheadVersion(idDto.id, user);
  }

  @Post('versions/actual/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.CREATE, CrrPermissionEntity)
  @ApiOkResponse({
    description: 'Version promoted to actual',
    schema: {
      example: { id: 123, glSubheadId: 45, versionNumber: 7, isActual: true },
    },
  })
  async promoteCrrGlSubheadVersionAsActual(
    @Param() idDto: IdDtoPG,
    @GetUser() user: User,
  ): Promise<TCrrGlSubheadVersionViewMinimal> {
    return this.crrService.promoteCrrGlSubheadVersionAsActual(idDto.id, user);
  }

  // temp: endpoint to download error report for invalidated version
  @Get('versions/invalidated/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.VIEW, CrrPermissionEntity)
  @ApiFileDownload(
    'Download Error Report for invalid GL Subhead Version as CSV/XLSX file',
    'File successfully downloaded.',
  )
  async downloadVersionErrorReportFile(
    @Param() idDto: IdDtoPG,
    @Query() dto: DownloadCrrGlSubheadVersionDto,
  ): Promise<StreamableFile> {
    return await this.crrService.downloadVersionErrorReport(idDto.id, dto);
  }

  // temp: endpoint to delete invalidated version
  @Delete('versions/invalidated/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.DELETE, CrrPermissionEntity)
  async deleteInvalidatedCrrGlSubheadVersion(
    @Param() idDto: IdDtoPG,
  ): Promise<void> {
    return this.crrService.deleteInvalidatedCrrGlSubheadVersion(idDto.id);
  }
}
