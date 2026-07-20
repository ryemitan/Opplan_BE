import { ApiProperty } from '@nestjs/swagger';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';

/** Template context-bar metadata (AOP-6614 AC 3.1). */
export class OpPlanTemplatePreviewMetaEntity {
  @ApiProperty()
  name: string;

  @ApiProperty({ enum: EOpPlanTemplateStatus })
  status: EOpPlanTemplateStatus;

  @ApiProperty({ nullable: true, type: Number })
  year: number | null;
}

/**
 * Response of `GET /v1/op-plan-templates/:id/preview` — a materialized OP-Plan
 * body for the selected entity plus the template context-bar metadata. Nothing
 * is persisted (AOP-6614).
 */
export class OpPlanTemplatePreviewEntity {
  @ApiProperty({
    description: 'Resolved OP Plan title (title-format tokens filled).',
  })
  title: string;

  @ApiProperty({
    type: Object,
    description:
      'Materialized OP-Plan body keyed by section uid — same shape as a ' +
      'persisted OP Plan document body; rendered by the FE OP-Plan builder.',
  })
  sections: Record<string, unknown>;

  @ApiProperty({ type: OpPlanTemplatePreviewMetaEntity })
  template: OpPlanTemplatePreviewMetaEntity;
}
