import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  EntityBaseFormValues,
  EntityWithName,
} from '@common/database/schemas/entity-base-form-values.schema';
import { StepSchema, Step } from '@common/database/schemas/step.schema';
import { Types } from 'mongoose';
import { EOperationPlanSubsectionEntityType } from '@common/enums/operation-plan.enum';
import { isUUID } from 'class-validator';

@Schema({ _id: false })
export class Activity extends EntityBaseFormValues {
  @Prop({ required: true, enum: [EOperationPlanSubsectionEntityType.ACTIVITY] })
  type: EOperationPlanSubsectionEntityType.ACTIVITY;

  @Prop({ type: [StepSchema], required: false })
  children?: Types.Array<Step>;

  @Prop({ type: EntityWithName, required: false })
  objective?: EntityWithName;

  @Prop({
    type: [String],
    required: false,
    validate: { validator: (v: string[]) => v.every((id) => isUUID(id, 4)) },
    message: 'keyProcesses must contain only UUID v4 strings',
  })
  keyProcesses?: Types.Array<string>;
}

export const ActivitySchema = SchemaFactory.createForClass(Activity);
