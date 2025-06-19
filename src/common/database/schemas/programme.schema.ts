import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  EntityBaseFormValues,
  EntityWithName,
} from '@common/database/schemas/entity-base-form-values.schema';
import {
  Activity,
  ActivitySchema,
} from '@common/database/schemas/activity.schema';
import { Types } from 'mongoose';
import { EOperationPlanSubsectionEntityType } from '@common/enums/operation-plan.enum';

@Schema({ _id: false })
export class Programme extends EntityBaseFormValues {
  @Prop({
    required: true,
    enum: [EOperationPlanSubsectionEntityType.PROGRAMME],
  })
  type: EOperationPlanSubsectionEntityType.PROGRAMME;

  @Prop({ type: [ActivitySchema], required: true })
  children: Types.Array<Activity>;

  @Prop({ type: EntityWithName, required: false })
  objective?: EntityWithName;
}

export const ProgrammeSchema = SchemaFactory.createForClass(Programme);
