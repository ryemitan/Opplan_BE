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
        table: {
          columns: [
            {
              size: 50,
              header: 'Column 1',
              accessorKey: 'col1',
            },
            {
              size: 50,
              header: 'Column 2',
              accessorKey: 'col2',
            },
          ],
          data: [
            {
              col1: 'Row 1, Column 1',
              col2: 'Row 1, Column 2',
            },
            {
              col1: 'Row 2, Column 1',
              col2: 'Row 2, Column 2',
            },
          ],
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
