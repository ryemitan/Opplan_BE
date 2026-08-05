import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Column, Table, TableSchema } from './table.schema';

/**
 * A configurable Work Programmes pillar table (AOP-6181). Unlike the legacy
 * fixed tables, each carries its own resolved `label` (the template's
 * TitleFormat with the assigned-entities token already substituted at
 * materialization) and a `required` flag (drives the builder's "≥1 row before
 * submit" rule). `columns`/`data` reuse the shared table shape.
 */
@Schema({ _id: false })
export class WorkProgramPillarTable {
  @Prop({ required: false, type: String })
  uid?: string;

  @Prop({ required: true, type: String })
  label: string;

  @Prop({ required: true, type: Boolean })
  required: boolean;

  @Prop({ type: [Column], required: true })
  columns: Column[];

  @Prop({ type: [Object] })
  data: Record<string, unknown>[];
}

export const WorkProgramPillarTableSchema = SchemaFactory.createForClass(
  WorkProgramPillarTable,
);

/**
 * A Work Programmes pillar/objective on an OP document. Two shapes share this
 * schema (additive union — AOP-6181):
 *  - **Legacy (2024–2026)**: the fixed `id` + `strategicTable` / `newProductsTable`
 *    / (Pillar 4) `fundingStrategiesTable` triple, built by
 *    `buildWorkProgrammesSection`. Byte-identical to pre-6181 documents.
 *  - **Configurable (2027+)**: `tables[]` — an admin-defined list of pillar
 *    tables materialized from the template payload.
 * A pillar carries exactly one of the two; the builder branches on `tables`
 * presence. All legacy-only fields are therefore optional; `name` is common to
 * both. Existing published documents keep the legacy shape and read unchanged.
 */
@Schema({ _id: false })
export class WorkProgramSection {
  @Prop({ required: false, type: String })
  uid?: string;

  @Prop({ required: false, type: Number })
  id?: number;

  @Prop({ required: true, type: String })
  name: string;

  @Prop({ required: false, type: String })
  strategicTableTitle?: string;

  @Prop({ required: false, type: TableSchema })
  strategicTable?: Table;

  @Prop({ required: false, type: TableSchema })
  newProductsTable?: Table;

  @Prop({ required: false, type: TableSchema })
  fundingStrategiesTable?: Table;

  @Prop({ type: [WorkProgramPillarTableSchema], required: false })
  tables?: WorkProgramPillarTable[];
}

export const WorkProgramSectionSchema =
  SchemaFactory.createForClass(WorkProgramSection);
