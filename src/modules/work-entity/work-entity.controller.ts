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
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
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
import { ApiCsvDownload } from '@common/decorators/api.csv.decorator';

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
  async getEntities() {
    return await this.workEntityService.getAllEntities();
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

  // not implemented yet
  // @ApiCsvUpload('Upload CSV')
  // @ApiResponse(uploadWorkEntitiesViaCSVResponse)
  // @ApiResponse(invalidFileTypeResponse)
  // @Post('users/bulk')
  // @UseInterceptors(
  //   FileInterceptor('file', buildCsvMulterOptions({ maxFileSizeMb: 100 })),
  // )
  // async uploadCsvFile(
  //   @UploadedFile() file: Express.Multer.File,
  // ): Promise<IAddUsersFromFileResponse> {
  // await validateCsvData(file, UploadUserFromCsvDto);
  // return this.fileService.processFile(file);
  // }
}
