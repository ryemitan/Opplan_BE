import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsEnum } from 'class-validator';
import { EPermissionAction } from '@common/enums/permission-action.enum';

export class GetOperationPlanPermissionsDto {
  @ApiProperty({
    example: [
      EPermissionAction.CREATE_OP_PLAN,
      EPermissionAction.VIEW_OP_PLAN,
      EPermissionAction.UPDATE_OP_PLAN,
      EPermissionAction.REQUEST_DOCUMENT_REVIEW,
    ],
    required: true,
  })
  @IsArray()
  @ArrayNotEmpty()
  actions: [
    EPermissionAction.CREATE_OP_PLAN,
    EPermissionAction.VIEW_OP_PLAN,
    EPermissionAction.UPDATE_OP_PLAN,
    EPermissionAction.REQUEST_DOCUMENT_REVIEW,
  ];
}
