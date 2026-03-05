import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

class Column {
  @Prop({ required: false })
  size?: number;

  @Prop({ required: true })
  header: string;

  @Prop({ required: true })
  accessorKey: string;
}

@Schema({ _id: false })
export class Table {
  @Prop({ type: [Column], required: true })
  columns: Column[];

  @Prop({ type: [Map], of: String })
  data: Record<string, string | string[]>[];
}

export const TableSchema = SchemaFactory.createForClass(Table);
