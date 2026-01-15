import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, Min } from 'class-validator';
import { EWorkEntityResponsibleKind } from '@common/enums/work-entity.enum';

export class UploadWorkEntitiesContextDto {
  @ApiProperty({
    example: EWorkEntityResponsibleKind.DIVISION,
    description: 'Responsible division or department',
    enum: EWorkEntityResponsibleKind,
  })
  @IsEnum(EWorkEntityResponsibleKind)
  responsibleKind: EWorkEntityResponsibleKind;

  @ApiProperty({ example: 123 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  responsibleId: number;
}
