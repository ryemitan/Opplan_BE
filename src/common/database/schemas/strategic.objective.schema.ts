import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { EntityWithName } from '@common/database/schemas/entity-base-form-values.schema';
import { EOpPlanObjectivesType } from '@common/enums/operation-plan.enum';
import {
  DepartmentObjective,
  DepartmentObjectiveSchema,
} from '@common/database/schemas/department.objective.schema';
import {
  DivisionObjective,
  DivisionObjectiveSchema,
} from '@common/database/schemas/division.objective.schema';
import { Types } from 'mongoose';

@Schema({ _id: false })
export class StrategicObjective extends EntityWithName {
  @Prop({ required: true })
  type: EOpPlanObjectivesType.STRATEGIC_OBJECTIVE;

  @Prop({
    required: true,
    type: [DepartmentObjectiveSchema, DivisionObjectiveSchema],
  })
  children: Types.Array<DepartmentObjective | DivisionObjective>;
}

export const StrategicObjectiveSchema =
  SchemaFactory.createForClass(StrategicObjective);
