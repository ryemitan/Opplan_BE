import { Document } from 'mongoose';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** Persisted batch item; `kind` matches internal notification routing. */
@Schema({ _id: false, id: false })
export class CommentNotificationBatchEventSubdoc {
  @Prop({ required: true })
  eventKey: string;

  @Prop({ required: true })
  kind: string;

  @Prop({ required: true })
  commentId: string;

  @Prop({ required: false, default: null })
  replyId: string | null;

  @Prop({ required: true })
  actorUserId: number;
}

const CommentNotificationBatchEventSchema = SchemaFactory.createForClass(
  CommentNotificationBatchEventSubdoc,
);

@Schema({ collection: 'comment_notification_batch', timestamps: true })
export class CommentNotificationBatch extends Document {
  @Prop({ required: true })
  userId: number;

  @Prop({ required: true, index: true })
  planId: string;

  @Prop({ required: true, index: true })
  flushAt: Date;

  @Prop({ type: [CommentNotificationBatchEventSchema], default: [] })
  events: CommentNotificationBatchEventSubdoc[];
}

export const CommentNotificationBatchSchema = SchemaFactory.createForClass(
  CommentNotificationBatch,
);

CommentNotificationBatchSchema.index(
  { userId: 1, planId: 1 },
  { unique: true },
);
