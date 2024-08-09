import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Table, TableSchema } from '@common/database/schemas/table.schema';

@Schema({ _id: false })
export class Section {
  @Prop({ required: true })
  title: string;

  @Prop({ type: Map, of: String })
  content: Map<string, string>;

  @Prop({ type: TableSchema, required: false })
  table?: Table;
}

export const SectionSchema = SchemaFactory.createForClass(Section);
