import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  IsArray,
  ValidateNested,
  IsOptional,
  IsEnum,
  IsIn,
} from 'class-validator';
import { ETemplateTitleToken } from '@modules/op-plan-template/enums/template-title-token.enum';

class OpPlanTemplateSectionDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ type: [Object] })
  @IsArray()
  items: Record<string, unknown>[];
}

class TitleSegmentTextDto {
  @IsIn(['text'])
  kind: 'text';

  @IsString()
  @IsNotEmpty()
  value: string;
}

class TitleSegmentTokenDto {
  @IsIn(['token'])
  kind: 'token';

  @IsEnum(ETemplateTitleToken)
  token: ETemplateTitleToken;
}

export class UpdateOpPlanTemplateDto {
  @ApiProperty()
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  @IsNotEmpty()
  name: string;

  @ApiProperty({ type: [Object], nullable: true, required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object, {
    discriminator: {
      property: 'kind',
      subTypes: [
        { value: TitleSegmentTextDto, name: 'text' },
        { value: TitleSegmentTokenDto, name: 'token' },
      ],
    },
    keepDiscriminatorProperty: true,
  })
  opPlanTitleFormat?: (TitleSegmentTextDto | TitleSegmentTokenDto)[] | null;

  @ApiProperty({ type: [OpPlanTemplateSectionDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OpPlanTemplateSectionDto)
  sections: OpPlanTemplateSectionDto[];
}
