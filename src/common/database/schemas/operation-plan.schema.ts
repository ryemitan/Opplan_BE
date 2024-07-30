import { Document } from 'mongoose';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import {
  Section,
  SectionSchema,
} from '@common/database/schemas/section.schema';

@Schema({ collection: 'OperationPlan', timestamps: true })
export class OperationPlan extends Document {
  @Prop({ required: true })
  entityType: EOperationPlanEntityType;

  @Prop({ required: true })
  entityId: number;

  @Prop({ required: true })
  year: number;

  @Prop({ required: true })
  opPlanHTML: string;

  @Prop({ type: Map, of: SectionSchema, required: true })
  sections: Map<string, Section>;

  createdAt?: Date;
  updatedAt?: Date;
}

export const OperationPlanSchema = SchemaFactory.createForClass(OperationPlan);
