import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { EntityWithName } from '@common/database/schemas/entity-base-form-values.schema';
import { EOpPlanObjectivesType } from '@common/enums/operation-plan.enum';

@Schema({ _id: false })
export class DepartmentObjective extends EntityWithName {
  @Prop({ required: true })
  type: EOpPlanObjectivesType.DEPARTMENTAL_OBJECTIVE;

  @Prop({ required: true })
  activityId: number;
}

export const DepartmentObjectiveSchema =
  SchemaFactory.createForClass(DepartmentObjective);
