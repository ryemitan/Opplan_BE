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

  /**
   * The admin-entered label of the template element this table was materialized
   * from (AOP-6968) — the heading the OP builder renders above it. Only
   * {@link Section.keyProcessesTable} populates it; the legacy `Section.table`
   * field and the legacy Work Programmes triple predate labels and carry none.
   * Omitted when the admin left it blank, in which case no heading is rendered.
   * The per-table wrappers {@link SectionTable} and `WorkProgramPillarTable`
   * declare their own `label` and do not rely on this one.
   */
  @Prop({ required: false, type: String })
  label?: string;

  @Prop({ type: [Column], required: true })
  columns: Column[];

  @Prop({ type: [Object] })
  data: Record<string, unknown>[];
}

export const TableSchema = SchemaFactory.createForClass(Table);

/**
 * Which template element a section table was materialized from. Both the plain
 * customizable Table and the unique Risks & Mitigants table produce the same
 * columns/rows shape, so the kind is the only thing that tells them apart on
 * the plan document.
 */
export type TSectionTableKind = 'table' | 'risksMitigants';

/**
 * One custom table on an OP section (AOP-6971). A template section may hold
 * several Table elements, so — unlike the single legacy `Section.table` field —
 * each entry carries the identity the section-level fields cannot express: the
 * admin-entered `label`, its own `required` flag, and the `kind`. Mirrors
 * {@link WorkProgramPillarTable}, the equivalent per-table wrapper on
 * configurable Work Programmes pillars.
 */
@Schema({ _id: false })
export class SectionTable {
  @Prop({ required: false, type: String })
  uid?: string;

  // Draft-optional in the template while a section holds a single table, so it
  // is omitted rather than defaulted when the admin left it blank.
  @Prop({ required: false, type: String })
  label?: string;

  @Prop({ required: true, type: Boolean })
  required: boolean;

  @Prop({
    required: true,
    type: String,
    enum: ['table', 'risksMitigants'] satisfies TSectionTableKind[],
  })
  kind: TSectionTableKind;

  @Prop({ type: [Column], required: true })
  columns: Column[];

  @Prop({ type: [Object] })
  data: Record<string, unknown>[];
}

export const SectionTableSchema = SchemaFactory.createForClass(SectionTable);
