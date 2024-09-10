import { Prop } from '@nestjs/mongoose';
import {
  AssessmentLevel,
  AssessmentLevelSchema,
} from '@common/database/schemas/assessmentLevel.schema';

export class EntityWithName {
  @Prop({ required: true })
  id: number;

  @Prop({ required: true })
  name: string;
}

export class EntityBaseFormValues {
  @Prop({ type: Object, required: false })
  item?: EntityWithName;

  @Prop({ required: false })
  budget?: number;

  @Prop({ type: [AssessmentLevelSchema], required: false })
  assessmentLevel?: AssessmentLevel[];
}
