import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { SerializedEditorState } from '@modules/operation-plan/interfaces/serialized-editor-state.interface';
import { IsSerializedEditorState } from '@modules/operation-plan/validation/is-serialized-editor-state.decorator';

export class CommentAnchorDto {
  @ApiProperty({
    description: 'Opaque uid of the target item in plan sections',
  })
  @IsString()
  @IsNotEmpty()
  itemUid: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subField?: string;
}

export class CreateOperationPlanCommentDto {
  @ApiProperty({ type: CommentAnchorDto })
  @ValidateNested()
  @Type(() => CommentAnchorDto)
  anchor: CommentAnchorDto;

  @ApiProperty({
    description: 'Lexical editor serialized state (JSON object)',
    type: 'object',
    additionalProperties: true,
  })
  @IsSerializedEditorState()
  text: SerializedEditorState;

  @ApiProperty({
    description:
      'Rendered HTML fragment of the comment (same as client display)',
  })
  @IsString()
  renderedHtml: string;

  @ApiProperty({
    description:
      'Mongo id of the user’s edit copy (must belong to current user and plan)',
  })
  @IsMongoId()
  @IsNotEmpty()
  editingCopyId: string;

  @ApiPropertyOptional({
    description:
      'User ids mentioned in the comment (for notifications and UI); must exist and have view access to this plan',
    type: [Number],
    example: [1, 2],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsInt({ each: true })
  @Min(1, { each: true })
  mentionedUserIds?: number[];
}
