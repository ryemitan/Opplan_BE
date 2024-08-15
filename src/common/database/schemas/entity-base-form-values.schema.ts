import { Types } from 'mongoose';
import { Prop } from '@nestjs/mongoose';

export class EntityBaseFormValues {
  @Prop({ required: false })
  budget?: number;

  @Prop({ type: [Types.ObjectId], ref: 'EntityWithTitle', required: false })
  assessmentLevel?: Types.Array<Types.ObjectId>;
}
