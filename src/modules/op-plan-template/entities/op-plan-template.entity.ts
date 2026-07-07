import { ApiExtraModels, ApiProperty } from '@nestjs/swagger';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { TitleFormat } from '@modules/op-plan-template/types/title-format.type';
import {
  TITLE_FORMAT_ITEMS_SCHEMA,
  TitleSegmentTextDto,
  TitleSegmentTokenDto,
} from '@modules/op-plan-template/dto/title-format.dto';

export class OpPlanTemplateUserEntity {
  @ApiProperty()
  id: number;

  @ApiProperty()
  firstName: string;

  @ApiProperty()
  lastName: string;
}

@ApiExtraModels(TitleSegmentTextDto, TitleSegmentTokenDto)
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

  @ApiProperty({
    nullable: true,
    type: 'array',
    items: TITLE_FORMAT_ITEMS_SCHEMA,
  })
  opPlanTitleFormat: TitleFormat | null;
}

@ApiExtraModels(TitleSegmentTextDto, TitleSegmentTokenDto)
export class TemplateItemEntity {
  @ApiProperty()
  uid: string;

  @ApiProperty({ enum: ETemplateItemType })
  type: ETemplateItemType;

  @ApiProperty({ description: 'Stored position within the section (1-based).' })
  order: number;

  @ApiProperty({
    description:
      'Admin-entered subsection name. May be empty while the template is a ' +
      'draft.',
  })
  label: string;

  @ApiProperty({
    description:
      'Whether the element must be filled before submitting the OP Plan.',
  })
  required: boolean;

  @ApiProperty({
    type: 'array',
    items: TITLE_FORMAT_ITEMS_SCHEMA,
    description:
      'Predefined text as ordered plain-text and/or variable-token segments. ' +
      'May be empty.',
  })
  predefinedText: TitleFormat;

  @ApiProperty({
    description:
      'Render-time serial number within the section, derived from position ' +
      '(1-based). Not stored; updates automatically when items are reordered.',
  })
  serialNumber: number;
}

export class TemplateSectionEntity {
  @ApiProperty()
  uid: string;

  @ApiProperty({
    type: 'array',
    items: TITLE_FORMAT_ITEMS_SCHEMA,
    description: 'Section title as ordered text/token segments.',
  })
  titleFormat: TitleFormat;

  @ApiProperty({ description: 'Stored render position (1-based).' })
  order: number;

  @ApiProperty({
    description:
      'Render-time serial number derived from position (1-based). Not stored; ' +
      'updates automatically when sections are reordered.',
  })
  serialNumber: number;

  @ApiProperty({ type: [TemplateItemEntity] })
  items: TemplateItemEntity[];
}

export class OpPlanTemplateDetailsEntity extends OpPlanTemplateEntity {
  @ApiProperty({ type: [TemplateSectionEntity] })
  sections: TemplateSectionEntity[];
}
