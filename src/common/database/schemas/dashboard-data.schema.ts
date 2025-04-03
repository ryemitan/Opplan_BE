import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { Document, SchemaTypes, Types } from 'mongoose';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import {
  TierTrackingLevel,
  TierTrackingLevelSchema,
} from '@common/database/schemas/tier-tracking-level.schema';

@Schema({ collection: 'dashboard_data', timestamps: true })
export class DashboardData extends Document {
  @Prop({ type: SchemaTypes.ObjectId, ref: OperationPlan.name, required: true })
  id: string;

  @Prop({ required: true })
  status: EOperationPlanStatus;

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  year: number;

  @Prop({ required: true })
  entity_type: EOperationPlanEntityType;

  @Prop({ required: false })
  entity_id?: number;

  @Prop({ required: false })
  department_id?: number;

  @Prop({ required: false, type: [TierTrackingLevelSchema] })
  tier?: Types.Array<TierTrackingLevel>;

  @Prop({ required: false })
  activity_id?: number;

  @Prop({ required: false })
  object_id?: number;

  @Prop({ required: false })

  type?: string;

  @Prop({ required: false })
  step_budget?: number;

  @Prop({ required: false })
  step_status: string;

  @Prop({ required: false, type: Object })
  object_status: string;

  @Prop({ required: true, type: Object })
  step: Object;

  @Prop({ type: [Object], required: false })
  manpower?: Object[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const DashboardDataSchema = SchemaFactory.createForClass(DashboardData);
