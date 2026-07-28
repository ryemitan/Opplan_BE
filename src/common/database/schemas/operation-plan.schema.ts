import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { EArchiveReason } from '@modules/operation-plan/enums/archive-reason.enum';
import { Document, Schema as TypesSchemas, Types } from 'mongoose';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import {
  Section,
  SectionSchema,
} from '@common/database/schemas/section.schema';
import {
  ApprovedByUser,
  ApprovedByUserSchema,
} from '@common/database/schemas/approved-by-user.schema';
import {
  ApprovalDates,
  ApprovalDatesSchema,
} from '@common/database/schemas/approval-dates.schema';
import { CreatedByUser } from '@common/database/schemas/created-by-user.schema';
import { OperationPlanCopy } from '@common/database/schemas/operation-plan-copy.schema';

@Schema({ collection: 'operationplan', timestamps: true })
export class OperationPlan extends Document {
  @Prop({ required: true })
  entityType: EOperationPlanEntityType;

  @Prop({ required: true })
  entityId: number;

  @Prop({ required: true })
  year: number;

  @Prop({ required: false })
  opPlanHTML: string;

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  status: EOperationPlanStatus;

  @Prop({
    required: false,
    type: ApprovedByUserSchema,
  })
  approvedByUser: ApprovedByUser;

  @Prop({ type: Map, of: SectionSchema, required: true })
  sections: Map<string, Section>;

  @Prop({ required: false, type: TypesSchemas.Types.Mixed })
  changedByUser?: number | CreatedByUser;

  @Prop({ required: true, type: TypesSchemas.Types.Mixed })
  createdByUser: number | CreatedByUser;

  @Prop({ required: false })
  pdfFilename?: string;

  @Prop({
    type: [{ type: Types.ObjectId, ref: OperationPlanCopy.name }],
    default: [],
  })
  copies: OperationPlanCopy[];

  createdAt?: Date;
  updatedAt?: Date;

  @Prop({ required: false })
  publishedAt?: Date;

  @Prop({ required: false, type: ApprovalDatesSchema })
  approvalDates?: ApprovalDates;

  @Prop({ required: true, default: false, index: true })
  isArchived: boolean;

  @Prop({ required: false, default: null })
  archivedAt: Date | null;

  @Prop({ required: false, default: null })
  archivedByUserId: number | null;

  @Prop({ required: false, default: null })
  archiveReason: EArchiveReason | null;

  /** When true, plan is never selected by automatic yearly archiving (set when unarchiving after auto-archive). */
  @Prop({ required: true, default: false, index: true })
  exemptFromAutoArchive: boolean;

  /**
   * The template this plan was created from. Null for plans created before the
   * template feature and for years that use the hardcoded structure (≤ 2026).
   * Stored as a string (consistent with how cross-collection ids are kept here).
   */
  @Prop({ type: String, required: false, default: null })
  templateId?: string | null;

  /**
   * True for plans using the legacy hardcoded structure (created before the
   * template feature); false for plans materialized from a published template.
   * Lets validation pick the old vs new rule set with an explicit flag instead
   * of sniffing `templateId` (AOP-6534). Set to `false` on template-driven
   * creation; backfilled on existing plans as `templateId == null`. Defaults to
   * `true` so any untagged document is treated conservatively as legacy.
   */
  @Prop({ required: true, default: true })
  legacyOpPlan: boolean;
}

export const OperationPlanSchema = SchemaFactory.createForClass(OperationPlan);

// Supports "which plans were created from this template?" — required by every
// template management operation (unpublish guard, year-lock, republish diff).
OperationPlanSchema.index({ templateId: 1 });
