import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsMongoId, IsNotEmpty, IsString } from 'class-validator';
import { ESectionMoveDirection } from '@modules/op-plan-template/enums/section-move-direction.enum';

export class TemplateSectionParamsDto {
  @ApiProperty({
    example: '66a1e8c74d373f766447957c',
    description: 'Template id',
  })
  @IsMongoId({ message: 'Invalid MongoDB ObjectId' })
  @IsNotEmpty()
  readonly id: string;

  @ApiProperty({
    example: 'b3f1c2a4-5d6e-7f80-9a1b-2c3d4e5f6a7b',
    description: 'Section uid',
  })
  @IsString()
  @IsNotEmpty()
  readonly sectionUid: string;
}

export class MoveTemplateSectionParamsDto extends TemplateSectionParamsDto {
  @ApiProperty({
    enum: ESectionMoveDirection,
    example: ESectionMoveDirection.UP,
  })
  @IsEnum(ESectionMoveDirection)
  readonly direction: ESectionMoveDirection;
}
