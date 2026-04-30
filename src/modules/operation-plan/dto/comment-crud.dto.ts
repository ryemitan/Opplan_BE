import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty } from 'class-validator';
import { IsMongoId } from '@common/validation/custom-validation-functions';
import { SerializedEditorState } from '@modules/operation-plan/interfaces/serialized-editor-state.interface';
import { IsSerializedEditorState } from '@modules/operation-plan/validation/is-serialized-editor-state.decorator';

export class CommentIdParamDto {
  @ApiProperty({ description: 'Comment id' })
  @IsMongoId()
  @IsNotEmpty()
  commentId: string;
}

export class ReplyIdParamDto {
  @ApiProperty({ description: 'Reply id' })
  @IsMongoId()
  @IsNotEmpty()
  replyId: string;
}

/** Single DTO for routes with both path params (Swagger reflects both; avoid intersection types). */
export class CommentReplyRouteParamsDto {
  @ApiProperty({ description: 'Comment id' })
  @IsMongoId()
  @IsNotEmpty()
  commentId: string;

  @ApiProperty({ description: 'Reply id' })
  @IsMongoId()
  @IsNotEmpty()
  replyId: string;
}

export class UpdateOperationPlanCommentDto {
  @ApiProperty({
    description: 'Lexical editor serialized state (JSON object)',
    type: 'object',
    additionalProperties: true,
  })
  @IsSerializedEditorState()
  text: SerializedEditorState;
}

export class CreateCommentReplyDto {
  @ApiProperty({
    description: 'Lexical editor serialized state (JSON object)',
    type: 'object',
    additionalProperties: true,
  })
  @IsSerializedEditorState()
  text: SerializedEditorState;
}

export class UpdateCommentReplyDto {
  @ApiProperty({
    description: 'Lexical editor serialized state (JSON object)',
    type: 'object',
    additionalProperties: true,
  })
  @IsSerializedEditorState()
  text: SerializedEditorState;
}
