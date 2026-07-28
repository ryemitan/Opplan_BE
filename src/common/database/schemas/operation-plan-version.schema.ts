import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { Document } from 'mongoose';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import {
  Section,
  SectionSchema,
} from '@common/database/schemas/section.schema';
import {
  VersionCreatedBy,
  VersionCreatedBySchema,
} from '@common/database/schemas/version-created-by.schema';
import {
  ApprovedByUser,
  ApprovedByUserSchema,
} from '@common/database/schemas/approved-by-user.schema';
import {
  ApprovalDates,
  ApprovalDatesSchema,
} from '@common/database/schemas/approval-dates.schema';

@Schema({ collection: 'operationplanversion', timestamps: true })
export class OperationalPlanVersion extends Document {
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

  @Prop({
    required: false,
    type: ApprovedByUserSchema,
  })
  approvedByUser: ApprovedByUser;

  @Prop({ type: Map, of: SectionSchema, required: true })
  sections: Map<string, Section>;

  @Prop({ required: false })
  changedByUser?: number;

  @Prop({ required: true })
  createdByUser: number;

  @Prop({ required: true })
  documentId: string;

  @Prop({ required: true })
  version: string;

  @Prop({ required: true, type: VersionCreatedBySchema })
  versionCreatedBy: VersionCreatedBy;

  @Prop({ required: false, type: ApprovalDatesSchema })
  approvalDates?: ApprovalDates;

  /** Mirrors `OperationPlan.templateId` — snapshotted from the source plan. */
  @Prop({ type: String, required: false, default: null })
  templateId?: string | null;

  /** Mirrors `OperationPlan.legacyOpPlan` — snapshotted from the source plan. */
  @Prop({ required: true, default: true })
  legacyOpPlan: boolean;

  createdAt?: Date;
  updatedAt?: Date;
}

export const OperationalPlanVersionSchema = SchemaFactory.createForClass(
  OperationalPlanVersion,
);
