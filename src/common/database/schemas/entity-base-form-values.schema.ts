import { Types } from 'mongoose';
import { Prop } from '@nestjs/mongoose';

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

  @Prop({ type: [Types.ObjectId], ref: 'EntityWithTitle', required: false })
  assessmentLevel?: Types.Array<Types.ObjectId>;
}
