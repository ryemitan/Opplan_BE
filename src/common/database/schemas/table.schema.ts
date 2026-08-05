import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export class Column {
  @Prop({ required: false })
  size?: number;

  @Prop({ required: true })
  header: string;

  @Prop({ required: true })
  accessorKey: string;

  // AOP-6181: optional help text shown via a column info icon. Populated only
  // by configurable Work Programmes pillar tables; absent on every other table.
  @Prop({ required: false })
  tooltip?: string;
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
