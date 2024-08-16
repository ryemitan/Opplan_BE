import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Table, TableSchema } from '@common/database/schemas/table.schema';
import { Types } from 'mongoose';
import { Unit } from '@common/database/schemas/unit.schema';
import { Activity } from '@common/database/schemas/activity.schema';
import { Programme } from '@common/database/schemas/programme.schema';
import { Initiative } from '@common/database/schemas/initiative.schema';
import { Department } from '@common/database/schemas/department.schema';

@Schema({ _id: false })
export class Section {
  @Prop({ required: true })
  title: string;

  @Prop({ type: Map, of: Object })
  content: Map<string, object>;

  @Prop({ type: TableSchema, required: false })
  table?: Table;

  @Prop({
    type: [Object],
    required: false,
  })
  entities?: Types.Array<Unit | Activity | Programme | Initiative | Department>;
}

export const SectionSchema = SchemaFactory.createForClass(Section);
