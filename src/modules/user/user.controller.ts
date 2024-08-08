import { User } from '@common/database/models/user.model';
import { GetUser } from '@common/decorators/get-user.decorator';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { unauthorizedExceptionResponse } from '@common/response-samples/auth.response';
import { commonValidationErrorResponse } from '@common/response-samples/common.response';
import { IdDtoPG } from '@common/validation/common.dto';
import { UpdateUserDto } from '@modules/user/dto/update-user.dto';
import { CreateUserDto } from '@modules/user/dto/user.dto';
import {
  Body,
  Controller,
  Get,
  Post,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Query,
  Delete,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { UserService } from '@modules/user/user.service';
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
  createUserResponse,
  deleteUserResponse,
  getUsersResponse,
  invalidFileTypeResponse,
  updateUserResponse,
  uploadUsersFromCSVResponse,
  userEmailExists,
  userEmployeeIdExists,
  userGetMeResponse,
} from '@common/response-samples/user.response';
import { GetUserDto } from '@modules/user/dto/get-user.dto';

@ApiTags('User')
@Controller('user')
export class UserController {
  constructor(protected readonly usersService: UserService) {}

  @Post()
  @ApiResponse(createUserResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(userEmailExists)
  @ApiResponse(userEmployeeIdExists)
  @CheckPermission(EPermissionAction.MANIPULATE_USER, 'User')
  async create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  @Get('/me')
  @UseGuards(OktaAuthGuard)
  @ApiResponse(userGetMeResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  async getMe(@GetUser() user: User) {
    return this.usersService.getUserWithNestedAssignments(user.id);
  }

  @Get()
  @ApiResponse(getUsersResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @CheckPermission(EPermissionAction.MANIPULATE_USER, 'User')
  async findAllUsers(@Query() data: GetUserDto) {
    return this.usersService.findAll(data);
  }

  @Patch('/:id')
  @ApiResponse(updateUserResponse)
  @ApiResponse(userEmailExists)
  @ApiResponse(userEmployeeIdExists)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @CheckPermission(EPermissionAction.MANIPULATE_USER, 'User')
  async update(@Param() query: IdDtoPG, @Body() data: UpdateUserDto) {
    return this.usersService.update(query.id, data);
  }

  @Delete('/:id')
  @ApiResponse(deleteUserResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @CheckPermission(EPermissionAction.MANIPULATE_USER, 'User')
  async deactivate(@Param() query: IdDtoPG) {
    return this.usersService.deactivate(query.id);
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
  @Post('upload')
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
  @CheckPermission(EPermissionAction.MANIPULATE_USER, 'User')
  async uploadCsvFile(
    @UploadedFile() file: Express.Multer.File,
  ): Promise<IAddUsersFromFileResponse> {
    await validateCsvData(file, CreateUserDto);
    return this.usersService.processFile(file);
  }
}
