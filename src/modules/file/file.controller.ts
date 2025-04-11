import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Post,
  Put,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { validateCsvData } from '@common/helpers/csv-validation';
import { TEN_MEGA_BYTES_IN_BYTES } from '@common/constanst/constants';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { IAddUsersFromFileResponse } from '@modules/user/interfaces/user.interface';
import {
  invalidFileTypeResponse,
  uploadUsersFromCSVResponse,
} from '@common/response-samples/user.response';
import { UploadUserFromCsvDto } from '@modules/user/dto/upload-user-from-csv.dto';
import { FileService } from '@modules/file/file.service';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { ENodeEnv } from '@common/enums/node-env.enum';
import {
  getUsersBulkUploadTemplateNotFoundResponse,
  getUsersBulkUploadTemplateResponse,
  getUsersBulkUploadTemplateSummary,
} from '@common/response-samples/file.response';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import {
  UserGuidePermissionEntity,
  UserPermissionEntity,
} from '@common/permissions/entities';
import { Readable } from 'stream';

@ApiTags('File')
@Controller('file')
export class FileController {
  constructor(
    protected readonly fileService: FileService,
    protected readonly appConfigService: AppConfigService,
  ) {}

  @ApiOperation({ summary: 'Get user guide metadata' })
  @CheckPermission(EPermissionAction.READ, UserGuidePermissionEntity)
  @Get('user-guide')
  async getUserGuideMeta() {
    const userGuideMeta = await this.fileService.fetchUserGuideMeta();
    return userGuideMeta;
  }

  @ApiOperation({ summary: 'Get user guide preview url' })
  @CheckPermission(EPermissionAction.READ, UserGuidePermissionEntity)
  @Get('user-guide/preview')
  async getUserGuidePreview() {
    const userGuidePreviewUrl =
      await this.fileService.fetchUserGuidePreviewUrl();
    return userGuidePreviewUrl;
  }

  @ApiOperation({ summary: 'Upload user guide to S3' })
  @ApiConsumes('multipart/form-data')
  @CheckPermission(
    EPermissionAction.MANIPULATE_USER_GUIDE,
    UserGuidePermissionEntity,
  )
  @Put('user-guide')
  @UseInterceptors(FileInterceptor('file'))
  async uploadUserGuide(
    @UploadedFile() file: Express.Multer.File,
  ): Promise<void> {
    const stream = Readable.from(file.buffer);
    await this.fileService.uploadUserGuideStream(
      stream,
      file.originalname,
      file.mimetype,
      file.size,
    );
  }

  @Delete('user-guide')
  @ApiOperation({ summary: 'Delete user guide' })
  @CheckPermission(
    EPermissionAction.MANIPULATE_USER_GUIDE,
    UserGuidePermissionEntity,
  )
  async deleteUserGuide(): Promise<void> {
    await this.fileService.deleteUserGuide();
  }

  @ApiOperation({ summary: 'Add users from CSV file' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiResponse(uploadUsersFromCSVResponse)
  @ApiResponse(invalidFileTypeResponse)
  @Post('users/bulk')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { files: 1, fileSize: TEN_MEGA_BYTES_IN_BYTES },
      fileFilter: (_req, file, cb) => {
        const allowedMimeTypes = ['text/csv'];
        if (!allowedMimeTypes.includes(file.mimetype)) {
          cb(
            new BadRequestException(CONTENT_ERROR_VOCABULARY.INVALID_FILE_TYPE),
            false,
          );
        } else if (file?.size > TEN_MEGA_BYTES_IN_BYTES) {
          cb(
            new BadRequestException(
              CONTENT_ERROR_VOCABULARY.MAX_FILE_SIZE_REACHED,
            ),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  async uploadCsvFile(
    @UploadedFile() file: Express.Multer.File,
  ): Promise<IAddUsersFromFileResponse> {
    await validateCsvData(file, UploadUserFromCsvDto);
    return this.fileService.processFile(file);
  }

  @ApiOperation(getUsersBulkUploadTemplateSummary)
  @ApiResponse(getUsersBulkUploadTemplateResponse)
  @ApiResponse(getUsersBulkUploadTemplateNotFoundResponse)
  @CheckPermission(EPermissionAction.MANIPULATE_USER, UserPermissionEntity)
  @Get('users/template/users-upload')
  async downloadUsersBulkUploadTemplate(@Res() res: Response): Promise<void> {
    const env = this.appConfigService.appEnv;

    if (env !== ENodeEnv.LOCAL) {
      const fileKey =
        this.appConfigService.awsS3UsersBulkUploadTemplateFileName;
      const bucketName =
        this.appConfigService.awsS3BucketNameUsersUploadBulkTemplate;

      const fileStream = await this.fileService.getFileFromS3(
        bucketName,
        fileKey,
      );

      res.header('Content-Type', 'text/csv');
      res.header('Content-Disposition', `attachment; filename=${fileKey}`);

      fileStream.pipe(res);
    } else {
      res.send();
    }
  }
}
