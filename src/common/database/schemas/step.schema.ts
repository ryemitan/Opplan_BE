import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  EntityBaseFormValues,
  EntityWithName,
} from '@common/database/schemas/entity-base-form-values.schema';
import { Schema as MongooseSchema } from 'mongoose';
import {
  EOperationPlanSubsectionEntityType,
  StepEntityTargetType,
} from '@common/enums/operation-plan.enum';
import {
  Measure,
  MeasureSchema,
} from '@common/database/schemas/measure.schema';
import { PlannedTimeUnit } from './planned-time-unit';

@Schema({ _id: false })
export class Step extends EntityBaseFormValues {
  @Prop({ required: true, enum: [EOperationPlanSubsectionEntityType.STEP] })
  type: EOperationPlanSubsectionEntityType.STEP;

  @Prop()
  description?: string;

  @Prop({ type: [{ type: MongooseSchema.Types.Mixed }] })
  manpower?: Array<string | Record<string, any>>;

  @Prop()
  outcomes?: string;

  @Prop()
  timeline?: number;

  @Prop({ type: MeasureSchema, required: false })
  measure?: Measure;

  @Prop()
  tracking?: string;

  @Prop({
    type: {
      type: { type: String, enum: Object.values(StepEntityTargetType) },
      targetDate: String,
      targetCurrency: Number,
      targetPercentage: Number,
      targetNumber: Number,
      targetText: String,
    },
    _id: false,
  })
  target?: Record<string, any>;

  @Prop({ type: EntityWithName, required: false })
  objective?: EntityWithName;

  @Prop({ type: Number, required: false })
  plannedTime?: number;

  @Prop({ type: String, enum: Object.values(PlannedTimeUnit), required: false })
  plannedTimeUnit?: string;
}

export const StepSchema = SchemaFactory.createForClass(Step);
