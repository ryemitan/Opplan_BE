import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  SectionTable,
  SectionTableSchema,
  Table,
  TableSchema,
} from '@common/database/schemas/table.schema';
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
import {
  ManpowerTable,
  ManpowerTableSchema,
} from '@common/database/schemas/manpower-table.schema';
import { IObjectiveActivityNode } from '@modules/operation-plan/interfaces/activity-entity.interface';
import {
  WorkProgramSection,
  WorkProgramSectionSchema,
} from './work-program-section.schema';
import { Project } from './project.schema';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';

@Schema({ _id: false })
export class Section {
  @Prop({ required: true })
  title: string;

  @Prop({ type: [ContentSchema], required: false })
  content?: Content;

  /**
   * **Legacy, read-only.** The single table field every plan used before
   * `tables[]` existed, and the only table shape in version snapshots published
   * back then. Nothing writes it any more — materialization, the builder and
   * copy-from-plan all go through {@link Section.tables} — but it is still read
   * as a fallback so historical documents keep rendering. Never write it on a
   * new plan: a section can hold several tables and this field can only hold
   * one, which is exactly the bug AOP-6971 fixed.
   */
  @Prop({ type: TableSchema, required: false })
  table?: Table;

  /**
   * Every custom table on the section, in template item order (AOP-6971) — the
   * source of truth. Written at materialization whenever the template section
   * holds at least one Table / Risks & Mitigants element. Absent on plans
   * created before this field existed; those carry {@link Section.table} alone
   * and readers fall back to it.
   */
  @Prop({ type: [SectionTableSchema], required: false })
  tables?: SectionTable[];

  /**
   * `default: null` is load-bearing, not cosmetic. Mongoose auto-initializes an
   * array path to `[]` on EVERY section unless a default says otherwise, which
   * made `Array.isArray(section.entities)` true everywhere and broke the
   * presence-based resolvers in `section-access.util.ts` — `getEntitiesSection`
   * returned the first section (Overview) instead of the one holding the OP Plan
   * Elements on every template plan. Only the section that actually owns the
   * part is written an array (by materialization), so a null default is what
   * makes "has this part" answerable. Matches `workPrograms` / `objectives` /
   * `objectviesActivitiesHierarchy`, which carry it for the same reason.
   */
  @Prop({
    type: [Object],
    required: false,
    default: null,
  })
  entities?: Types.Array<
    Unit | Activity | Project | Programme | Initiative | Department
  >;

  /** Null-defaulted for the same reason as {@link Section.entities}. */
  @Prop({
    type: [ManpowerSchema],
    required: false,
    default: null,
  })
  manpower?: Types.Array<Manpower>;

  /**
   * The Manpower element's label and column set as the template defines them
   * (AOP-6968). Separate from {@link Section.manpower}, which holds the rows the
   * plan user fills in — the two together are one table. Absent on plans
   * materialized before this field existed and on non-template plans; readers
   * fall back to the predefined column set those plans always rendered.
   */
  @Prop({
    type: ManpowerTableSchema,
    required: false,
  })
  manpowerTable?: ManpowerTable;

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

  /**
   * Whether `workPrograms` holds the configurable (2027+) pillars materialized
   * from the template's Work Programmes element, as opposed to the legacy
   * hardcoded 12-programme block (AOP-6977). The two shapes are otherwise told
   * apart by the presence of pillar `tables`, which an **empty** list cannot
   * express — and an entity assigned to no pillar legitimately materializes an
   * empty list (AC 9.3/10.2). Without this flag such a plan reads as legacy and
   * gets backfilled with the entity's Edit-panel work-programme selections.
   * Null on legacy plans and on plans materialized before this flag existed.
   */
  @Prop({ type: Boolean, required: false, default: null })
  workProgramsConfigurable?: boolean | null;

  @Prop({ type: String, required: false, default: null })
  subtitle?: string;

  /**
   * Stable identity of the section object itself (distinct from the child-level
   * `uid`s that `assignSectionUids` stamps on content/tables/entities/etc.).
   * Null for sections created before the template feature; backfilled by DCR.
   */
  @Prop({ type: String, required: false, default: null })
  uid?: string | null;

  /**
   * Render position. Decouples a section's order from its map key, so mandatory
   * sections can be reordered without moving their key. Null = legacy (order
   * follows the legacy section1..section8 key order).
   */
  @Prop({ type: Number, required: false, default: null })
  order?: number | null;

  /**
   * The `uid` of the template section this section was created from. Null for
   * plans not created from a template (all plans before the template feature).
   */
  @Prop({ type: String, required: false, default: null })
  templateSectionUid?: string | null;

  /**
   * The template element types on this section flagged `required` that have no
   * per-item wrapper to carry the flag (Budget / OP Plan Elements / Key
   * Processes / Manpower / Work Programmes / Risks / Table). Stamped from the
   * template at materialization (AOP-6708); the flag-driven validation engine
   * enforces presence/content of each listed part. Absent on legacy plans and
   * sections with no required named elements → nothing extra enforced.
   */
  @Prop({
    type: [String],
    enum: Object.values(ETemplateItemType),
    required: false,
  })
  requiredParts?: ETemplateItemType[];
}

export const SectionSchema = SchemaFactory.createForClass(Section);
