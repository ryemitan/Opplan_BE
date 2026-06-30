import { ApiProperty } from '@nestjs/swagger';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { TitleFormat } from '@modules/op-plan-template/types/title-format.type';

export class OpPlanTemplateUserEntity {
  @ApiProperty()
  id: number;

  @ApiProperty()
  firstName: string;

  @ApiProperty()
  lastName: string;
}

export class OpPlanTemplateEntity {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ enum: EOpPlanTemplateStatus })
  status: EOpPlanTemplateStatus;

  @ApiProperty({ nullable: true })
  year: number | null;

  @ApiProperty({ nullable: true })
  updatedAt: Date | null;

  @ApiProperty({ nullable: true, type: OpPlanTemplateUserEntity })
  changedByUser: OpPlanTemplateUserEntity | null;

  @ApiProperty({ nullable: true })
  createdAt: Date | null;

  @ApiProperty({ nullable: true, type: OpPlanTemplateUserEntity })
  createdByUser: OpPlanTemplateUserEntity | null;

  @ApiProperty({ nullable: true, type: OpPlanTemplateUserEntity })
  editingUser: OpPlanTemplateUserEntity | null;

  @ApiProperty({ nullable: true, type: [Object] })
  opPlanTitleFormat: TitleFormat | null;
}

export class OpPlanTemplateDetailsEntity extends OpPlanTemplateEntity {
  @ApiProperty({ type: [Object] })
  sections: Record<string, unknown>[];
}
