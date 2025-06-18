import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  EntityBaseFormValues,
  EntityWithName,
} from '@common/database/schemas/entity-base-form-values.schema';
import { StepSchema, Step } from '@common/database/schemas/step.schema';
import { Types } from 'mongoose';
import { EOperationPlanSubsectionEntityType } from '@common/enums/operation-plan.enum';

@Schema({ _id: false })
export class Activity extends EntityBaseFormValues {
  @Prop({ required: true, enum: [EOperationPlanSubsectionEntityType.ACTIVITY] })
  type: EOperationPlanSubsectionEntityType.ACTIVITY;

  @Prop({ type: [StepSchema], required: false })
  children?: Types.Array<Step>;

  @Prop({ type: EntityWithName, required: false })
  objective?: EntityWithName;
}

export const ActivitySchema = SchemaFactory.createForClass(Activity);
