import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Table, TableSchema } from '@common/database/schemas/table.schema';
import { Types } from 'mongoose';
import { Unit } from '@common/database/schemas/unit.schema';
import { Activity } from '@common/database/schemas/activity.schema';
import { Programme } from '@common/database/schemas/programme.schema';
import { Initiative } from '@common/database/schemas/initiative.schema';
import { Department } from '@common/database/schemas/department.schema';
import {
  ContentSchema,
  Content,
} from '@common/database/schemas/content.schema';
import { StrategicObjective } from '@common/database/schemas/strategic.objective.schema';
import {
  BudgetData,
  BudgetDataSchema,
} from '@common/database/schemas/budget-data.schema';
import {
  Manpower,
  ManpowerSchema,
} from '@common/database/schemas/manpower.schema';
import { IObjectiveActivityNode } from '@modules/operation-plan/interfaces/activity-entity.interface';
import {
  WorkProgramSection,
  WorkProgramSectionSchema,
} from './work-program-section.schema';
import { Project } from './project.schema';

@Schema({ _id: false })
export class Section {
  @Prop({ required: true })
  title: string;

  @Prop({ type: [ContentSchema], required: false })
  content?: Content;

  @Prop({ type: TableSchema, required: false })
  table?: Table;

  @Prop({
    type: [Object],
    required: false,
  })
  entities?: Types.Array<
    Unit | Activity | Project | Programme | Initiative | Department
  >;

  @Prop({
    type: [ManpowerSchema],
    required: false,
  })
  manpower?: Types.Array<Manpower>;

  @Prop({
    type: String,
    required: false,
  })
  budget?: string;

  @Prop({
    type: BudgetDataSchema,
    required: false,
  })
  budgetData?: BudgetData;

  @Prop({
    type: [Object],
    required: false,
    default: null,
  })
  objectives?: Types.Array<StrategicObjective>;

  @Prop({
    type: [Object],
    required: false,
    default: null,
  })
  objectviesActivitiesHierarchy?: Types.Array<IObjectiveActivityNode>;

  @Prop({ type: TableSchema, required: false })
  keyProcessesTable?: Table;

  @Prop({ type: [WorkProgramSectionSchema], required: false, default: null })
  workPrograms?: Types.Array<WorkProgramSection>;

  @Prop({ type: String, required: false, default: null })
  subtitle?: string;
}

export const SectionSchema = SchemaFactory.createForClass(Section);
