import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { CrrService } from './crr.service';
import { getCrrHierarchyTreeResponse } from '@common/response-samples/crr.response';
import { CrrPermissionEntity } from '@common/permissions/entities';
import { getCrrHierarchyTreeDto } from './dto/crr.dto';
import { TCrrHierarchyTreeResponse } from '@common/types/crr.types';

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
}
