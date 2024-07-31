import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class Section {
  @Prop({ required: true })
  title: string;

  @Prop({ type: Map, of: String })
  content: Map<string, string>;
}

export const SectionSchema = SchemaFactory.createForClass(Section);
