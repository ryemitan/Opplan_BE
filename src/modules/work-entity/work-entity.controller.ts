import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  Put,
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
import { Response } from 'express';
import { User } from '@common/database/models/user.model';
import { GetUser } from '@common/decorators/get-user.decorator';
import { WorkEntityService } from './work-entity.service';
import { CreateWorkEntityDto } from './dto/create-work-entity.dto';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { WorkEntityPermissionEntity } from '@common/permissions/entities';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { WorkEntityEntity } from './entities/work-entity.entity';
import { UpdateWorkEntityDto } from './dto/update-work-entity.dto';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { getEntitiesForWorkEntities } from '@common/response-samples/work-entity.response';
import {
  TOpRef,
  TWorkEntityNode,
} from './interfaces/work-entity-service.interface';
import { TWorkEntityMinimalRow } from './interfaces/work-entity-repository.interface';
import { GetByTypeDto } from './dto/get-work-entities.dto';
import { PaginationDto } from '@common/validation/common.dto';
import { GetAllWorkEntitiesDto } from './dto/get-all-work-entities-dto';
import {
  ApiCsvDownload,
  ApiFileUpload,
} from '@common/decorators/api.csv.decorator';
import { invalidFileTypeResponse } from '@common/response-samples/common.response';
import { FileInterceptor } from '@nestjs/platform-express';
import { buildSpreadsheetMulterOptions } from '@common/helpers/import-files-validation';
import { UploadWorkEntitiesViaCsvDto } from './dto/upload-work-entities.dto';
import { UploadWorkEntitiesContextDto } from './dto/upload-work-entities-context.dto';

@ApiTags('Work Program')
@Controller('work-entity')
export class WorkEntityController {
  constructor(private readonly workEntityService: WorkEntityService) {}

  @Post()
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.CREATE, WorkEntityPermissionEntity)
  async create(@GetUser() user: User, @Body() dto: CreateWorkEntityDto) {
    return this.workEntityService.create(dto, user);
  }

  @Get('/entities')
  @UseGuards(OktaAuthGuard)
  @ApiResponse(getEntitiesForWorkEntities)
  @CheckPermission(
    EPermissionAction.CAN_GET_ENTITIES_FOR_WORK_ENTITIES,
    WorkEntityPermissionEntity,
  )
  async getEntities(@GetUser() user: User) {
    return await this.workEntityService.getAllEntities(user);
  }

  @Get('/ops/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(
    EPermissionAction.CAN_GET_OPS_FOR_WORK_ENTITIES,
    WorkEntityPermissionEntity,
  )
  async getOPs(
    @Param('id') id: number,
    @Query() dto: PaginationDto,
    @GetUser() user: User,
  ): Promise<IPaginationOutput<TOpRef>> {
    return await this.workEntityService.getOPsByWorkEntityId(id, dto, user);
  }

  @Get('/by-type/:typeId')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.VIEW, WorkEntityPermissionEntity)
  async getByType(
    @Param('typeId') typeId: number,
    @Query() dto: GetByTypeDto,
    @GetUser() user: User,
  ): Promise<IPaginationOutput<TWorkEntityMinimalRow>> {
    return await this.workEntityService.getByType(typeId, dto, user);
  }

  @Get()
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.VIEW, WorkEntityPermissionEntity)
  async getFullTree(
    @GetUser() user: User,
    @Query() dto: GetAllWorkEntitiesDto,
  ): Promise<IPaginationOutput<WorkEntityEntity>> {
    return await this.workEntityService.getTree(dto, user);
  }

  @Get(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.VIEW, WorkEntityPermissionEntity)
  async getSubTree(
    @Param('id') id: number,
    @Query() dto: GetAllWorkEntitiesDto,
    @GetUser() user: User,
  ): Promise<IPaginationOutput<WorkEntityEntity>> {
    return await this.workEntityService.getTree(dto, user, id);
  }

  @Put(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.UPDATE, WorkEntityPermissionEntity)
  async update(
    @Param('id') id: number,
    @Body() dto: UpdateWorkEntityDto,
    @GetUser() user: User,
  ): Promise<TWorkEntityNode> {
    return this.workEntityService.update(id, dto, user);
  }

  @Delete(':id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.DELETE, WorkEntityPermissionEntity)
  async delete(@Param('id') id: number, @GetUser() user: User): Promise<void> {
    return this.workEntityService.delete(id, user);
  }

  @ApiCsvDownload(
    'Download CSV file from S3',
    'CSV file successfully retrieved and returned.',
  )
  @Get('/import/template')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.CREATE, WorkEntityPermissionEntity)
  @Header('Content-Type', 'text/csv')
  @Header(
    'Content-Disposition',
    'attachment; filename="OP_Plan_Elements_Template.csv"',
  )
  async downloadTemplate(): Promise<StreamableFile> {
    const stream = await this.workEntityService.getImportTemplate();
    return new StreamableFile(stream);
  }

  @Post('import/upload')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.CREATE, WorkEntityPermissionEntity)
  @ApiFileUpload(
    'Upload import file',
    ['text/csv'],
    {
      responsibleKind: { type: 'string', enum: ['division', 'department'] },
      responsibleId: { type: 'integer', minimum: 1 },
    },
    ['responsibleKind', 'responsibleId'],
  )
  @ApiOkResponse({
    description: 'All rows valid; JSON summary',
    schema: { example: { success: true, uploaded: 10 } },
  })
  @ApiUnprocessableEntityResponse({
    description: 'Validation errors — CSV with an "errors" column is returned',
    content: {
      'text/csv': { schema: { type: 'string', format: 'binary' } },
    },
  })
  @ApiResponse(invalidFileTypeResponse)
  @UseInterceptors(
    FileInterceptor(
      'file',
      buildSpreadsheetMulterOptions({
        maxFileSizeMb: 100,
        allowedMimeTypes: ['text/csv'],
      }),
    ),
  )
  async uploadImportFile(
    @UploadedFile() file: Express.Multer.File,
    @Body() uploadWorkEntitiesContextDto: UploadWorkEntitiesContextDto,
    @GetUser() user: User,
    @Res() res: Response,
  ): Promise<Response> {
    const processed = await this.workEntityService.processUpload(
      file,
      uploadWorkEntitiesContextDto,
      UploadWorkEntitiesViaCsvDto,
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

    return res.json({
      success: true,
      uploaded: processed.inserted,
    });
  }
}
