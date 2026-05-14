import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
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

  @ApiProperty({
    description: 'Rendered HTML fragment of the comment',
  })
  @IsString()
  renderedHtml: string;

  @ApiPropertyOptional({
    description: 'User ids mentioned in the comment text',
    type: [Number],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsInt({ each: true })
  @Min(1, { each: true })
  mentionedUserIds?: number[];
}

export class CreateCommentReplyDto {
  @ApiProperty({
    description: 'Lexical editor serialized state (JSON object)',
    type: 'object',
    additionalProperties: true,
  })
  @IsSerializedEditorState()
  text: SerializedEditorState;

  @ApiProperty({
    description: 'Rendered HTML fragment of the reply',
  })
  @IsString()
  renderedHtml: string;

  @ApiPropertyOptional({
    description: 'User ids mentioned in the reply',
    type: [Number],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsInt({ each: true })
  @Min(1, { each: true })
  mentionedUserIds?: number[];
}

export class UpdateCommentReplyDto {
  @ApiProperty({
    description: 'Lexical editor serialized state (JSON object)',
    type: 'object',
    additionalProperties: true,
  })
  @IsSerializedEditorState()
  text: SerializedEditorState;

  @ApiProperty({
    description: 'Rendered HTML fragment of the reply',
  })
  @IsString()
  renderedHtml: string;

  @ApiPropertyOptional({
    description: 'User ids mentioned in the reply',
    type: [Number],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsInt({ each: true })
  @Min(1, { each: true })
  mentionedUserIds?: number[];
}
