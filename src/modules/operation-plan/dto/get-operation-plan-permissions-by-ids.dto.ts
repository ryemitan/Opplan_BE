import { EPermissionAction } from '@common/enums/permission-action.enum';
import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsEnum, IsMongoId, IsOptional } from 'class-validator';

export class GetOperationPlanPermissionsByIdsDto {
  @ApiProperty({
    example: ['66a1e8c74d373f766447957c', '66a1e8c74d373f766447957d'],
    required: true,
  })
  @IsArray()
  @IsMongoId({ each: true, message: 'Invalid MongoDB ObjectId' })
  ids: string[];

  @IsOptional()
  @ApiProperty({
    example: [
      EPermissionAction.VIEW_OP_PLAN,
      EPermissionAction.UPDATE_OP_PLAN,
      EPermissionAction.REQUEST_DOCUMENT_REVIEW,
      EPermissionAction.REQUEST_EXECUTIVE_REVIEW,
    ],
    required: false,
  })
  @IsArray()
  @IsEnum(EPermissionAction, {
    each: true,
    message: 'Invalid permission action',
  })
  actions?: [
    EPermissionAction.VIEW_OP_PLAN,
    EPermissionAction.UPDATE_OP_PLAN,
    EPermissionAction.REQUEST_DOCUMENT_REVIEW,
    EPermissionAction.REQUEST_EXECUTIVE_REVIEW,
  ];
}
