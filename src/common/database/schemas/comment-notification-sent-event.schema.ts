import { Document } from 'mongoose';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'comment_notification_sent_event', timestamps: true })
export class CommentNotificationSentEvent extends Document {
  @Prop({ required: true })
  userId: number;

  @Prop({ required: true, index: true })
  planId: string;

  @Prop({ required: true })
  eventKey: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const CommentNotificationSentEventSchema = SchemaFactory.createForClass(
  CommentNotificationSentEvent,
);

CommentNotificationSentEventSchema.index(
  { userId: 1, planId: 1, eventKey: 1 },
  { unique: true },
);
