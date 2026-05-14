import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Table, TableSchema } from './table.schema';

@Schema({ _id: false })
export class WorkProgramSection {
  @Prop({ required: false, type: String })
  uid?: string;

  @Prop({ required: true, type: Number })
  id: number;

  @Prop({ required: true, type: String })
  name: string;

  @Prop({ required: true, type: String })
  strategicTableTitle: string;

  @Prop({ required: true, type: TableSchema })
  strategicTable: Table;

  @Prop({ required: true, type: TableSchema })
  newProductsTable: Table;

  @Prop({ required: false, type: TableSchema })
  fundingStrategiesTable?: Table;
}

export const WorkProgramSectionSchema =
  SchemaFactory.createForClass(WorkProgramSection);
