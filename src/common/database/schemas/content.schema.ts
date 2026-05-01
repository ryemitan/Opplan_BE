import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ESectionContentType } from '@common/enums/operation-plan.enum';

@Schema({ _id: false })
export class Content {
  @Prop({ required: false, type: String })
  uid?: string;

  @Prop({ required: true, enum: ESectionContentType })
  type: ESectionContentType;

  @Prop({ type: Object, required: true })
  value: object;
}

export const ContentSchema = SchemaFactory.createForClass(Content);
