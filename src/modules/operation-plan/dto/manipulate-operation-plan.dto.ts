import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt, IsNotEmpty, IsString } from 'class-validator';
import { IsNextYear } from '@common/validation/custom-validation-functions';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { EDepartmentType } from '@common/enums/department';
import { Type } from 'class-transformer';
import { SectionDto } from '@modules/operation-plan/dto/section.dto';
import { IsDynamicObject } from '@common/validation/dynamic-field-validator';

export class ManipulateOperationPlanDto {
  @ApiProperty({
    example: EOperationPlanEntityType.DEPARTMENT,
    description: `entity type(${Object.values(EOperationPlanEntityType).join()})`,
    required: true,
  })
  @IsEnum(EDepartmentType)
  entityType: EOperationPlanEntityType;

  @ApiProperty({
    example: 1,
    description: 'entity id',
    required: true,
  })
  @Type(() => Number)
  @IsInt()
  entityId: number;

  @ApiProperty({
    example: new Date().getFullYear() + 1,
    description: 'The year coming next the current year (upcoming year)',
    required: true,
  })
  @Type(() => Number)
  @IsInt()
  @IsNextYear({
    message: 'Year must be the next year relative to the current year.',
  })
  year: number;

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
