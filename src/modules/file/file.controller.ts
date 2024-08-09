import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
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

@ApiTags('File')
@Controller('file')
export class FileController {
  constructor(protected readonly fileService: FileService) {}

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
}
