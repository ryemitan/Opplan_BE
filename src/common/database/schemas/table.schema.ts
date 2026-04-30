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
  @Prop({ required: false, type: String })
  uid?: string;

  @Prop({ type: [Column], required: true })
  columns: Column[];

  @Prop({ type: [Object] })
  data: Record<string, unknown>[];
}

export const TableSchema = SchemaFactory.createForClass(Table);
