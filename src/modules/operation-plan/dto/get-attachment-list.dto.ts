import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId, IsNotEmpty } from 'class-validator';

export class GetAttachmentListDto {
  @ApiProperty({
    example: '6592008029c8c3e4dc76256c',
    description: 'OP document id',
    required: true,
  })
  @IsMongoId({ message: 'Invalid MongoDB ObjectId' })
  @IsNotEmpty()
  documentId: string;
}
