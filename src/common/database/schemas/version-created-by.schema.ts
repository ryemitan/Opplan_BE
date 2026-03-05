import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class VersionCreatedBy {
  @Prop({ required: true })
  id: number;

  @Prop({ required: true })
  firstName: string;

  @Prop({ required: true })
  lastName: string;
}

export const VersionCreatedBySchema =
  SchemaFactory.createForClass(VersionCreatedBy);
