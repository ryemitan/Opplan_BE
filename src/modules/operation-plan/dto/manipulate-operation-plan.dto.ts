import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';
import { SectionDto } from '@modules/operation-plan/dto/section.dto';
import { IsDynamicObject } from '@common/validation/dynamic-field-validator';
import { CreateOperationPlanDto } from '@modules/operation-plan/dto/create-operation-plan.dto';

export class ManipulateOperationPlanDto extends CreateOperationPlanDto {
  @ApiProperty({
    example: {
      section1: {
        title: 'test title',
        content: {
          subsection1: 'test',
          subsection2: 'test',
          description1: 'test',
          description2: 'test',
        },
      },
      section2: {
        title: 'test',
        content: {
          subsection1: 'test',
          description1: 'test',
        },
      },
    },
    description: 'OP plan sections',
    required: false,
  })
  @IsDynamicObject({ message: 'Sections must be a valid dynamic object' })
  sections: { [key: string]: SectionDto };

  @ApiProperty({
    example: 'html',
    description: 'operation plan HTML',
    required: true,
  })
  @IsString()
  @IsNotEmpty()
  opPlanHTML: string;
}
