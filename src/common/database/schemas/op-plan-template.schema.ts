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

  @Prop({ required: false, type: CreatedByUserSchema, default: null })
  changedByUser: CreatedByUser | null;

  @Prop({ required: false, type: CreatedByUserSchema, default: null })
  createdByUser: CreatedByUser | null;

  @Prop({ required: false, type: [Object], default: null })
  opPlanTitleFormat: Record<string, unknown>[] | null;

  // TODO(templates): type as TemplateSection[] (with typed `items: TemplateItem[]`)
  // once the element tickets land — Add Budget Element, Manpower, OP Plan
  // Elements, Key Processes, Work Programmes, and free-field types. Untyped for
  // now because item structure is owned by those tasks, not section CRUD.
  // See template-structure-proposal.md §3.2–3.5.
  @Prop({ required: false, type: [Object], default: [] })
  sections: Record<string, unknown>[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const OpPlanTemplateSchema =
  SchemaFactory.createForClass(OpPlanTemplate);
