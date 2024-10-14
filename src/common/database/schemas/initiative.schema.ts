import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { EntityBaseFormValues } from '@common/database/schemas/entity-base-form-values.schema';
import {
  Activity,
  ActivitySchema,
} from '@common/database/schemas/activity.schema';
import {
  Programme,
  ProgrammeSchema,
} from '@common/database/schemas/programme.schema';
import { Types } from 'mongoose';
import { EOperationPlanSubsectionEntityType } from '@common/enums/operation-plan.enum';

@Schema({ _id: false })
export class Initiative extends EntityBaseFormValues {
  @Prop({
    required: true,
    enum: [EOperationPlanSubsectionEntityType.INITIATIVE],
  })
  type: EOperationPlanSubsectionEntityType.INITIATIVE;

  @Prop({ type: [ProgrammeSchema, ActivitySchema], required: true })
  children: Types.Array<Programme | Activity>;
}

export const InitiativeSchema = SchemaFactory.createForClass(Initiative);
