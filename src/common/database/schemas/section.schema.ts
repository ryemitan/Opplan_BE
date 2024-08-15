import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Table, TableSchema } from '@common/database/schemas/table.schema';
import { Types } from 'mongoose';
import { UnitSchema, Unit } from '@common/database/schemas/unit.schema';
import {
  ActivitySchema,
  Activity,
} from '@common/database/schemas/activity.schema';
import {
  ProgrammeSchema,
  Programme,
} from '@common/database/schemas/programme.schema';
import {
  InitiativeSchema,
  Initiative,
} from '@common/database/schemas/initiative.schema';
import {
  DepartmentSchema,
  Department,
} from '@common/database/schemas/department.schema';

@Schema({ _id: false })
export class Section {
  @Prop({ required: true })
  title: string;

  @Prop({ type: Map, of: Object })
  content: Map<string, object>;

  @Prop({ type: TableSchema, required: false })
  table?: Table;

  @Prop({ required: true, default: false })
  withEntities: boolean;

  @Prop({
    type: [
      UnitSchema,
      ActivitySchema,
      ProgrammeSchema,
      InitiativeSchema,
      DepartmentSchema,
    ],
    required: function (this: Section) {
      return this.withEntities;
    },
  })
  entities?: Types.Array<Unit | Activity | Programme | Initiative | Department>;
}

export const SectionSchema = SchemaFactory.createForClass(Section);
