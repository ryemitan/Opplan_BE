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

/** Each reply gets its own `_id` (required for stable `replyId` in API and `arrayFilters`). */
@Schema()
export class CommentReplySubdoc {
  @Prop({ required: false, type: MongooseSchema.Types.ObjectId })
  _id?: Types.ObjectId;

  @Prop({ required: true })
  authorId: number;

  /** Lexical `SerializedEditorState` (opaque JSON object). */
  @Prop({ required: true, type: MongooseSchema.Types.Mixed })
  text: Record<string, unknown>;

  /** Rendered HTML fragment from client editor (mirror of `text` for display/email). */
  @Prop({ required: true, type: String, default: '' })
  renderedHtml: string;

  @Prop({ required: true, default: Date.now })
  createdAt: Date;

  @Prop({ required: true, default: Date.now })
  updatedAt: Date;

  @Prop({ required: true, type: [Number], default: [] })
  mentionedUserIds: number[];
}

const CommentReplySchema = SchemaFactory.createForClass(CommentReplySubdoc);

@Schema({ collection: 'operationplancomment', timestamps: true })
export class OperationPlanComment extends Document {
  @Prop({ required: true, index: true })
  planId: string;

  @Prop({ required: true, type: CommentAnchorSchema })
  anchor: CommentAnchorSubdoc;

  /** Lexical `SerializedEditorState` (opaque JSON object). */
  @Prop({ required: true, type: MongooseSchema.Types.Mixed })
  text: Record<string, unknown>;

  /** Rendered HTML fragment from client editor (mirror of `text`). */
  @Prop({ required: true, type: String, default: '' })
  renderedHtml: string;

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

  @Prop({ required: true, type: [Number], default: [] })
  mentionedUserIds: number[];

  @Prop({ required: false, default: null })
  resolvedByUserId: number | null;

  @Prop({ required: false, default: null })
  resolvedAt: Date | null;

  @Prop({ required: false, default: null })
  textEditedAt: Date | null;

  @Prop({ required: true, type: [CommentReplySchema], default: [] })
  replies: Types.Array<CommentReplySubdoc>;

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
