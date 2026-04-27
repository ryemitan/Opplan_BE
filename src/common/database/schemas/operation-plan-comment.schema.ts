import { Document, Schema as MongooseSchema, Types } from 'mongoose';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false, id: false })
export class CommentAnchorSubdoc {
  @Prop({ required: true })
  itemUid: string;

  @Prop({ required: false })
  subField?: string;
}

const CommentAnchorSchema = SchemaFactory.createForClass(CommentAnchorSubdoc);

@Schema({ collection: 'operationplancomment', timestamps: true })
export class OperationPlanComment extends Document {
  @Prop({ required: true, index: true })
  planId: string;

  @Prop({ required: true, type: CommentAnchorSchema })
  anchor: CommentAnchorSubdoc;

  /** Lexical `SerializedEditorState` (opaque JSON object). */
  @Prop({ required: true, type: MongooseSchema.Types.Mixed })
  text: Record<string, unknown>;

  @Prop({
    required: true,
    enum: ['active', 'resolved'],
    default: 'active',
  })
  status: 'active' | 'resolved';

  @Prop({
    required: true,
    enum: ['draft', 'published'],
    default: 'draft',
  })
  visibility: 'draft' | 'published';

  @Prop({ required: false, default: null })
  publishedAt: Date | null;

  @Prop({
    required: false,
    type: MongooseSchema.Types.ObjectId,
    default: null,
    index: true,
  })
  draftSourceCopyId: Types.ObjectId | null;

  @Prop({ required: true, index: true })
  authorId: number;

  @Prop({ required: false, default: null })
  resolvedByUserId: number | null;

  @Prop({ required: false, default: null })
  resolvedAt: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const OperationPlanCommentSchema =
  SchemaFactory.createForClass(OperationPlanComment);

OperationPlanCommentSchema.index({
  planId: 1,
  visibility: 1,
  authorId: 1,
});
OperationPlanCommentSchema.index({ planId: 1, status: 1 });
OperationPlanCommentSchema.index({ planId: 1, createdAt: -1 });
