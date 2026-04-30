import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CommentAnchorDto } from '@modules/operation-plan/dto/create-operation-plan-comment.dto';
import { SerializedEditorState } from '@modules/operation-plan/interfaces/serialized-editor-state.interface';

export class OperationPlanCommentAuthorEntity {
  @ApiProperty()
  id: number;

  @ApiProperty()
  firstName: string;

  @ApiProperty()
  lastName: string;
}

export class OperationPlanCommentReplyResponseEntity {
  @ApiProperty()
  id: string;

  @ApiProperty({
    description: 'Lexical serialized editor state',
    type: 'object',
    additionalProperties: true,
  })
  text: SerializedEditorState;

  @ApiProperty({ type: OperationPlanCommentAuthorEntity })
  author: OperationPlanCommentAuthorEntity;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  updatedAt: string;
}

export class OperationPlanCommentResponseEntity {
  @ApiProperty()
  id: string;

  @ApiProperty()
  planId: string;

  @ApiProperty({ type: CommentAnchorDto })
  anchor: CommentAnchorDto;

  @ApiProperty({
    description: 'Lexical serialized editor state',
    type: 'object',
    additionalProperties: true,
  })
  text: SerializedEditorState;

  @ApiProperty({ enum: ['active', 'resolved'] })
  status: 'active' | 'resolved';

  @ApiProperty({ enum: ['draft', 'published'] })
  visibility: 'draft' | 'published';

  @ApiProperty({ nullable: true, type: String })
  publishedAt: string | null;

  @ApiProperty({ type: OperationPlanCommentAuthorEntity })
  author: OperationPlanCommentAuthorEntity;

  @ApiPropertyOptional({
    type: OperationPlanCommentAuthorEntity,
    nullable: true,
  })
  resolvedBy?: OperationPlanCommentAuthorEntity | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  resolvedAt?: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  textEditedAt?: string | null;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  updatedAt: string;

  @ApiProperty({ type: [OperationPlanCommentReplyResponseEntity] })
  replies: OperationPlanCommentReplyResponseEntity[];
}
