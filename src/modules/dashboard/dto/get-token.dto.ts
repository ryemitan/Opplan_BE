import { IsString, IsArray } from 'class-validator';

export class GetTokenDto {
  @IsArray()
  @IsString({ each: true })
  ids: string[];
}
