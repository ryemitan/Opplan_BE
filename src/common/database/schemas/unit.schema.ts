import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import {
  Activity,
  ActivitySchema,
} from '@common/database/schemas/activity.schema';
import {
  Programme,
  ProgrammeSchema,
} from '@common/database/schemas/programme.schema';
import {
  Initiative,
  InitiativeSchema,
} from '@common/database/schemas/initiative.schema';
import { EOperationPlanSubsectionEntityType } from '@common/enums/operation-plan.enum';

@Schema({ _id: false })
export class Unit {
  @Prop({ required: true, enum: [EOperationPlanSubsectionEntityType.UNIT] })
  type: EOperationPlanSubsectionEntityType.UNIT;

  @Prop({ required: true })
  id: number;

  @Prop({ required: true })
  fullName: string;

  @Prop({
    type: [ActivitySchema, ProgrammeSchema, InitiativeSchema],
    required: true,
  })
  children: Types.Array<Activity | Programme | Initiative>;
}

export const UnitSchema = SchemaFactory.createForClass(Unit);
