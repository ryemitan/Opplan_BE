import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import {
  CreatedByUser,
  CreatedByUserSchema,
} from '@common/database/schemas/created-by-user.schema';

@Schema({ collection: 'op_plan_template', timestamps: true })
export class OpPlanTemplate extends Document {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, default: EOpPlanTemplateStatus.UNPUBLISHED })
  status: EOpPlanTemplateStatus;

  @Prop({ required: false, default: null })
  year: number | null;

  // AOP-6534/6678 — true for the migration-seeded default templates (Standard
  // Template + the legacy year templates 2024/2025/2026). Drives the Unpublish
  // freeze: a default year-template stays frozen while legacy OP plans exist for
  // its year (those plans aren't linked via templateId, so the created-from-template
  // count misses them). Never set for user-created templates.
  @Prop({ required: false, default: false })
  isDefault: boolean;

  @Prop({ required: false, type: CreatedByUserSchema, default: null })
  changedByUser: CreatedByUser | null;

  @Prop({ required: false, type: CreatedByUserSchema, default: null })
  createdByUser: CreatedByUser | null;

  @Prop({ required: false, type: [Object], default: null })
  opPlanTitleFormat: Record<string, unknown>[] | null;

  // Stored as loose objects: each section is
  // `{ uid, titleFormat, order, visibleForSubsidiary, items: TemplateItem[] }`.
  // The typed shape of sections and their `items[]` is enforced at the DTO +
  // service + entity layers (see TemplateItem — a `type`-discriminated union;
  // current members: Subsection Name `subsection` and Text Area `textArea`.
  // Budget/Manpower/OP Plan Elements/Key Processes/Work Programmes + free
  // fields extend the union as their tickets land). Sections and items both
  // carry `visibleForSubsidiary` (AOP-6736): default false, forced true for
  // the Work Programmes element and its owning section at save time.
  @Prop({ required: false, type: [Object], default: [] })
  sections: Record<string, unknown>[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const OpPlanTemplateSchema =
  SchemaFactory.createForClass(OpPlanTemplate);
