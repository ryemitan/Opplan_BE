import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { Document } from 'mongoose';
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

  @Prop({ required: false })
  changedByUser?: number;

  @Prop({ required: true })
  createdByUser: number;

  @Prop({ required: true, default: false })
  onEdit: boolean;

  @Prop({ required: false })
  pdfFilename?: string;

  @Prop({ required: false })
  lexicalDocument?: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const OperationPlanSchema = SchemaFactory.createForClass(OperationPlan);
