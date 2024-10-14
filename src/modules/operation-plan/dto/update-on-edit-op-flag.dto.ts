import { IsBoolean, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateOnEditOpFlagDto {
  @ApiProperty({
    example: true,
    description: 'OP on edit flag = true/false',
    required: true,
  })
  @IsBoolean()
  @IsNotEmpty()
  onEdit: boolean;
}
