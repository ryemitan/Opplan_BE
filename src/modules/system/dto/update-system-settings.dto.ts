import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

export class UpdateSystemSettingsDto {
  @ApiProperty({ maxLength: 256 })
  @IsString()
  @MaxLength(256)
  value: string;
}
