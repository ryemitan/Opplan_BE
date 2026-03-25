import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class ApprovalDates {
  @Prop({ required: true, type: Date })
  initial: Date;

  @Prop({ required: true, type: Date })
  mostRecent: Date;
}

export const ApprovalDatesSchema = SchemaFactory.createForClass(ApprovalDates);
