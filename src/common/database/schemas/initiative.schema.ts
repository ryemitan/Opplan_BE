import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  EntityBaseFormValues,
  EntityWithName,
} from '@common/database/schemas/entity-base-form-values.schema';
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
import { Project, ProjectSchema } from './project.schema';

@Schema({ _id: false })
export class Initiative extends EntityBaseFormValues {
  @Prop({
    required: true,
    enum: [EOperationPlanSubsectionEntityType.INITIATIVE],
  })
  type: EOperationPlanSubsectionEntityType.INITIATIVE;

  @Prop({
    type: [ProgrammeSchema, ProjectSchema, ActivitySchema],
    required: true,
  })
  children: Types.Array<Programme | Project | Activity>;

  @Prop({ type: EntityWithName, required: false })
  objective?: EntityWithName;
}

export const InitiativeSchema = SchemaFactory.createForClass(Initiative);
