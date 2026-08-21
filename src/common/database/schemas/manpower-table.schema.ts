import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/**
 * One Manpower Table column as materialized onto a plan section (AOP-6968).
 * Carried verbatim from the template element's column: `mandatory` marks the
 * predefined columns (org entity, division/department, current/required staff,
 * totals) that the builder locks and computes, admin-added ones are
 * non-mandatory. `label` keeps the raw template text — the dynamic headers
 * (`{Organization Entity Short Name}`, `Total {OP Year}`) are resolved for
 * display by the FE, exactly as they are on the template itself.
 */
@Schema({ _id: false })
export class ManpowerColumn {
  @Prop({ required: true, type: String })
  uid: string;

  @Prop({ required: true, type: String })
  label: string;

  @Prop({ required: true, type: Boolean })
  mandatory: boolean;
}

export const ManpowerColumnSchema =
  SchemaFactory.createForClass(ManpowerColumn);

/**
 * The Manpower element's template-defined shape on a plan section
 * (`Section.manpowerTable`, AOP-6968): the admin-entered element label and the
 * column set the builder renders. The table's **rows** are not here — manpower
 * is row-structured (unit + current/required staff) and lives in
 * `Section.manpower`; this carries only what the template defines and the plan
 * user cannot change. Absent on plans materialized before this field existed,
 * and on plans not created from a template at all.
 */
@Schema({ _id: false })
export class ManpowerTable {
  /** Omitted when the admin left the label blank → no heading is rendered. */
  @Prop({ required: false, type: String })
  label?: string;

  @Prop({ type: [ManpowerColumnSchema], required: true, default: [] })
  columns: ManpowerColumn[];
}

export const ManpowerTableSchema = SchemaFactory.createForClass(ManpowerTable);
