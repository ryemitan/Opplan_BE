import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

export class UpdateSystemSettingsDto {
  @ApiProperty({ maxLength: 30 })
  @IsString()
  @MaxLength(30)
  value: string;
}
