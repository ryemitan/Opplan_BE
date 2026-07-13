import { ApiProperty } from '@nestjs/swagger';
import { OpPlanTemplateUserEntity } from '@modules/op-plan-template/entities/op-plan-template.entity';

export class OpPlanTemplateErrorEntity {
  @ApiProperty({
    description: 'Stable domain error code — handle on this, not the message.',
    example: 213,
  })
  error_code: number;

  @ApiProperty({ example: 'Template not found.' })
  message: string;
}

export class OpPlanTemplateLockConflictEntity extends OpPlanTemplateErrorEntity {
  @ApiProperty({
    type: OpPlanTemplateUserEntity,
    description: 'The user currently holding the editing lock.',
  })
  editingUser: OpPlanTemplateUserEntity;
}

export class OpPlanTemplateMissingElementsEntity extends OpPlanTemplateErrorEntity {
  @ApiProperty({
    type: [String],
    description:
      'Human-readable names of the mandatory elements missing from the ' +
      'template (e.g. "Budget", "Key Processes Table").',
    example: ['Budget', 'Manpower Table'],
  })
  missingElements: string[];
}
