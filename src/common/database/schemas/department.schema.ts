import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import {
  Activity,
  ActivitySchema,
} from '@common/database/schemas/activity.schema';
import {
  Initiative,
  InitiativeSchema,
} from '@common/database/schemas/initiative.schema';
import { Unit, UnitSchema } from '@common/database/schemas/unit.schema';
import { EOperationPlanSubsectionEntityType } from '@common/enums/operation-plan.enum';

@Schema({ _id: false })
export class Department {
  @Prop({
    required: true,
    enum: [EOperationPlanSubsectionEntityType.DEPARTMENT],
  })
  type: EOperationPlanSubsectionEntityType.DEPARTMENT;

  @Prop({ required: true })
  id: number;

  @Prop({ required: true })
  fullName: string;

  @Prop({
    type: [ActivitySchema, InitiativeSchema, UnitSchema],
    required: true,
  })
  children: Types.Array<Activity | Initiative | Unit>;
}

export const DepartmentSchema = SchemaFactory.createForClass(Department);
