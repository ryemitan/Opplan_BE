import { Document, Types } from 'mongoose';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import {
  Section,
  SectionSchema,
} from '@common/database/schemas/section.schema';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';

@Schema({ collection: 'operation_plan_copy', timestamps: true })
export class OperationPlanCopy extends Document {
  @Prop({ required: true })
  entityType: EOperationPlanEntityType;

  @Prop({ required: true })
  entityId: number;

  @Prop({ required: true })
  year: number;

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  status: EOperationPlanStatus;

  @Prop({ type: Map, of: SectionSchema, required: true })
  sections: Map<string, Section>;

  /**
   * Immutable snapshot of the source plan's `sections` captured when this copy
   * was forked (`editStart`). Never mutated by subsequent saves. It is the
   * common ancestor for 3-way conflict detection (base vs published-main vs
   * this copy). Optional: copies forked before this field shipped lack it, and
   * conflict detection falls back to a 2-way diff for them (AOP-3677).
   */
  @Prop({ type: Map, of: SectionSchema, required: false })
  baseSections?: Map<string, Section>;

  @Prop({ required: true })
  createdByUser: number;

  @Prop({
    type: Types.ObjectId,
    ref: 'operationplan',
    required: true,
  })
  mainOpPlanId: OperationPlan;

  @Prop({ required: false })
  lexicalDocument?: string;

  @Prop({ required: true, default: false })
  isConflictsResolved: boolean;

  @Prop({ required: false })
  lastTimeResolved?: Date;

  /** Mirrors `OperationPlan.templateId` — copied from the source plan. */
  @Prop({ type: String, required: false, default: null })
  templateId?: string | null;

  /** Mirrors `OperationPlan.legacyOpPlan` — copied from the source plan. */
  @Prop({ required: true, default: true })
  legacyOpPlan: boolean;

  createdAt?: Date;
  updatedAt?: Date;
}

export const OperationalPlanCopySchema =
  SchemaFactory.createForClass(OperationPlanCopy);
