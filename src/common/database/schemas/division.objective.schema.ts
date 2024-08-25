import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { EntityWithName } from '@common/database/schemas/entity-base-form-values.schema';
import { EOpPlanObjectivesType } from '@common/enums/operation-plan.enum';

@Schema({ _id: false })
export class DivisionObjective extends EntityWithName {
  @Prop({ required: true })
  type: EOpPlanObjectivesType.DIVISIONAL_OBJECTIVE;

  @Prop({ required: true })
  activityId: number;
}

export const DivisionObjectiveSchema =
  SchemaFactory.createForClass(DivisionObjective);
