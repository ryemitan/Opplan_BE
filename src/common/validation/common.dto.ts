import {
  IsInt,
  Min,
  IsOptional,
  IsUUID,
  IsNotEmpty,
  IsMongoId,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class PaginationDto {
  @ApiProperty({
    example: 1,
    description: 'page number',
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  readonly page?: number = 1;

  @ApiProperty({
    example: 10,
    description: 'records limit',
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  readonly limit?: number = 10;
}

export class IdDtoPG {
  @ApiProperty({
    example: 1,
    description: 'record id',
    required: false,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  readonly id: number;
}

export class IdDtoMongo {
  @ApiProperty({
    example: '66a1e8c74d373f766447957c',
    description: 'record id',
    required: false,
  })
  @IsMongoId({ message: 'Invalid MongoDB ObjectId' })
  @IsNotEmpty()
  readonly id: string;
}
