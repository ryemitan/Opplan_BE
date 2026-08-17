import { OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan-validation.error.vocabulary';
import { BadRequestException, Injectable } from '@nestjs/common';
import {
  IKeyProcessesTableRow,
  IOperationPlanValidationEntityNode,
  IOperationPlanValidationEntityTraverseResult,
} from './interfaces/operation-plan-validation.interface';
import {
  EOperationPlanEntityType,
  EOperationPlanSubsectionEntityType,
  ESectionContentType,
} from '@common/enums/operation-plan.enum';
import {
  ItemWithValue,
  RichTextElementItem,
  TRichTextItem,
  IRichTextTextItem,
  IRichTextValue,
} from '@common/interfaces/operation-plan.interface';
import { InjectModel } from '@nestjs/sequelize';
import { WorkProgramToSubsidiary } from '@common/database/models/work-programs-to-subsidiaries.model';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { AssessmentLevelService } from '@modules/assessment-level/assessment.level.service';
import { collectTierTrackingIds } from './utils/tier-usage-scan.util';

/** Human labels for named-field elements, used in configurable-`required` errors. */
const NAMED_PART_LABELS: Partial<Record<ETemplateItemType, string>> = {
  [ETemplateItemType.OP_PLAN_ELEMENTS]: 'OP Plan Elements',
  [ETemplateItemType.BUDGET]: 'Budget',
  [ETemplateItemType.KEY_PROCESSES]: 'Key Processes',
  [ETemplateItemType.MANPOWER_TABLE]: 'Manpower',
  [ETemplateItemType.TABLE]: 'Table',
  [ETemplateItemType.RISKS_MITIGANTS_TABLE]: 'Risks and Mitigants',
};

/** Human labels for content items (Subsection / Text Area). */
const CONTENT_ELEMENT_LABELS: Partial<Record<ESectionContentType, string>> = {
  [ESectionContentType.SUBSECTION]: 'Subsection',
  [ESectionContentType.DESCRIPTION]: 'Text Area',
};

@Injectable()
export class OperationPlanValidationService {
  constructor(
    @InjectModel(WorkProgramToSubsidiary)
    private readonly workProgramToSubsidiary: typeof WorkProgramToSubsidiary,
    private readonly assessmentLevelService: AssessmentLevelService,
  ) {}

  async validateOperationPlanForReview(document: any): Promise<void> {
    this.validateGeneralSection(document);

    // Write-side mirror of the retire rule (AOP-1234): the dropdowns hide
    // retired tiers, but a stale/direct client can still tag one — reject it
    // here rather than let a retired tier reach the reports. Applies to every
    // entity type and both legacy + template plans.
    await this.validateNoRetiredTiers(document);

    // Template-driven plans (legacyOpPlan === false) run the new part-resolving
    // engine; legacy plans (true / absent) keep the untouched positional rules
    // below — their submit-for-review verdicts stay byte-identical (AOP-6708).
    if (document.legacyOpPlan === false) {
      this.validateTemplatePlan(document);
      return;
    }

    if (document.entityType === EOperationPlanEntityType.SUBSIDIARY) {
      const hasWorkProgram = !!(await this.workProgramToSubsidiary.findOne({
        where: { subsidiaryId: document.entityId },
      }));
      this.validateSection2(document, hasWorkProgram);
      const allowedSections = ['section2'];
      const documentSections = Object.keys(document.sections || {}).filter(
        (s) => s.startsWith('section'),
      );
      const hasOnlyAllowedSections = documentSections.every((s) =>
        allowedSections.includes(s),
      );
      if (!hasOnlyAllowedSections) {
        throw new BadRequestException(
          OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_2_ONLY_FOR_SUBSIDIARIES,
        );
      }
    } else {
      this.validateSection1(document);
      this.validateSection2(document);
      this.validateSection3(document);
      this.validateSection4(document);
      this.validateSection5(document);
      this.validateSection6(document);
      this.validateSection7(document);
    }
  }

  private validateGeneralSection(document: any): void {
    if (!document.title || !document.year || !document.entityId) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.GENERAL_SECTION_MISSING_FIELDS,
      );
    }
  }

  /**
   * Reject a plan that tags a retired tier (AOP-1234). Collects every op-type
   * tier id referenced by a `tierTrackingLevel` across the sections tree
   * (depth-independent) and rejects if any belongs to a retired tier. A plan
   * with no tier tags (e.g. a subsidiary Work-Programmes-only OP) is a no-op.
   */
  private async validateNoRetiredTiers(document: any): Promise<void> {
    const ids = new Set<number>();
    collectTierTrackingIds(document.sections, ids);
    if (!ids.size) {
      return;
    }
    const retired = await this.assessmentLevelService.getRetiredTierLevelIds([
      ...ids,
    ]);
    if (retired.length) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.OP_REFERENCES_RETIRED_TIER,
      );
    }
  }

  /**
   * The flag-driven engine for template plans (`legacyOpPlan === false`). Walks
   * the sections and enforces the built-in mandatory "parts" by resolving each
   * element off its populated named `Section` field (key- and
   * position-independent) — never by a `sectionN` literal.
   */
  private validateTemplatePlan(document: any): void {
    const sections = this.getSectionValues(document.sections);

    // AC 10.6: every configurable Work Programmes table flagged `required` needs
    // ≥1 filled row. Runs before the subsidiary short-circuit so it applies to
    // every entity type; a no-op for legacy plans (no `tables[]`).
    this.validateWorkProgrammesRequiredTables(sections);

    if (document.entityType === EOperationPlanEntityType.SUBSIDIARY) {
      // Subsidiary OPs materialize to the Work Programmes part only; require it.
      // Resolve by `Array.isArray`, not `!== undefined`: the shared Section
      // schema defaults `workPrograms` to `null` on every section, so a bare
      // `!== undefined` check matches all sections and never gates. Only the
      // materialized WP section carries an actual `workPrograms` array.
      const hasWorkProgrammes = sections.some((s) =>
        Array.isArray(s?.workPrograms),
      );
      if (!hasWorkProgrammes) {
        throw new BadRequestException(
          OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.WORK_PROGRAMMES_REQUIRED_FOR_SUBSIDIARY,
        );
      }
      return;
    }

    this.validateOpPlanElementsPart(sections);
    this.validateBudgetPart(sections);
    this.validateManpowerPart(sections);
    this.validateKeyProcessesPart(sections);
    this.validateConfigurableRequired(sections);
  }

  /**
   * Configurable per-element `required` enforcement (AOP-6708): beyond the
   * built-in breakers, any element the template flagged `required` (stamped onto
   * the plan at materialization — `content[].required` for Subsection/Text Area,
   * `section.requiredParts` for named elements) must be present/filled.
   * Visibility needs no separate handling: materialization omits
   * `visibleForSubsidiary:false` elements from subsidiary plans, so a
   * hidden-for-entity element is never stamped/present and cannot be enforced.
   */
  private validateConfigurableRequired(sections: any[]): void {
    for (const section of sections) {
      const sectionName: string = section?.title ?? '';
      for (const item of section?.content ?? []) {
        if (item?.required && !this.hasText(item)) {
          this.throwRequiredNotFilled(
            CONTENT_ELEMENT_LABELS[item.type as ESectionContentType] ??
              'element',
            sectionName,
          );
        }
      }
      this.validateRequiredSectionTables(section, sectionName);
      for (const type of section?.requiredParts ?? []) {
        // Work Programmes has no element-level requirement (AOP-6978): whether
        // an entity must fill anything is decided per pillar/objective by the
        // template's "Assigned Organizational Entity" config, and enforced
        // per-table by `validateWorkProgrammesRequiredTables` above. An entity
        // assigned to no pillar materializes an empty `workPrograms` and must
        // still be able to submit. Plans stamped before this rule changed keep
        // the stale entry in `requiredParts`, so skip it here rather than only
        // at materialization.
        if (type === ETemplateItemType.WORK_PROGRAMMES) {
          continue;
        }
        // `requiredParts` cannot say *which* table is required when a section
        // holds several, so once `tables[]` is populated the per-table pass
        // above is authoritative for both table types (AOP-6971) and this
        // coarse check would only duplicate — or misattribute — its verdict.
        // Emptiness is the test, not presence: Mongoose auto-initializes every
        // declared array path, so a hydrated legacy section carries
        // `tables: []` and must still fall through to `requiredParts`.
        if (
          section?.tables?.length > 0 &&
          (type === ETemplateItemType.TABLE ||
            type === ETemplateItemType.RISKS_MITIGANTS_TABLE)
        ) {
          continue;
        }
        if (!this.isNamedPartFilled(section, type)) {
          this.throwRequiredNotFilled(
            NAMED_PART_LABELS[type as ETemplateItemType] ?? 'element',
            sectionName,
          );
        }
      }
    }
  }

  /**
   * Per-table `required` enforcement for a section's `tables[]` (AOP-6971):
   * every table the template flagged `required` must carry at least one filled
   * row. A section may hold several tables with different flags, which the
   * type-level `requiredParts` cannot express. The error names the admin's
   * table label when there is one, so the user can tell two tables apart.
   * Plans materialized before `tables[]` existed carry an empty array here
   * (Mongoose auto-initializes it) → no-op, and `requiredParts` keeps covering
   * them.
   */
  private validateRequiredSectionTables(
    section: any,
    sectionName: string,
  ): void {
    if (!section?.tables?.length) {
      return;
    }
    for (const table of section.tables) {
      if (table?.required && !this.tableHasContentRow(table)) {
        this.throwRequiredNotFilled(
          table.label?.trim() ||
            NAMED_PART_LABELS[
              table.kind === 'risksMitigants'
                ? ETemplateItemType.RISKS_MITIGANTS_TABLE
                : ETemplateItemType.TABLE
            ] ||
            'Table',
          sectionName,
        );
      }
    }
  }

  /**
   * Throws the configurable-`required` failure, enriched so the client can tell
   * the user *what* is missing and *where*: the static `error_code` (258) is
   * kept, the message is made specific, and `elementType` / `sectionName` are
   * added as machine-readable fields (spread pattern, so the code stays the
   * stable contract while the copy is contextual).
   */
  private throwRequiredNotFilled(
    elementType: string,
    sectionName: string,
  ): never {
    throw new BadRequestException({
      ...OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.REQUIRED_ELEMENT_NOT_FILLED,
      message: sectionName
        ? `Required "${elementType}" in section "${sectionName}" has not been filled.`
        : `Required "${elementType}" has not been filled.`,
      elementType,
      sectionName,
    });
  }

  private isNamedPartFilled(section: any, type: ETemplateItemType): boolean {
    switch (type) {
      case ETemplateItemType.OP_PLAN_ELEMENTS:
        return !!section.entities?.length;
      case ETemplateItemType.BUDGET:
        return !!section.budgetData;
      case ETemplateItemType.MANPOWER_TABLE:
        return !!section.manpower?.length;
      case ETemplateItemType.KEY_PROCESSES:
        // Looser than the authoritative built-in `validateKeyProcessesPart`
        // (which requires content in the "Key Processes" column specifically).
        // Safe because that stricter check runs first and fail-fasts — this only
        // sees an already-valid table. Keep the built-in as the KP source of truth.
        return this.tableHasContentRow(section.keyProcessesTable);
      case ETemplateItemType.TABLE:
      case ETemplateItemType.RISKS_MITIGANTS_TABLE:
        return this.tableHasContentRow(this.resolveSectionTable(section));
      default:
        return true;
    }
  }

  /**
   * A section's custom table, wherever it lives (AOP-6971). `tables[]` is the
   * source of truth and the only field the editor writes; the single `table`
   * field is the legacy shape, still carried by documents the migration has not
   * reached. Both point at the same table, so the first entry is the answer.
   */
  private resolveSectionTable(section: any): any {
    return section?.tables?.length ? section.tables[0] : section?.table;
  }

  private tableHasContentRow(table: any): boolean {
    return !!table?.data?.some((row: Record<string, unknown>) =>
      Object.values(row).some((v) => this.hasRichTextContent(v)),
    );
  }

  /**
   * AC 10.6 (AOP-6181): every configurable Work Programmes pillar table flagged
   * `required` must carry at least one filled row before the OP Plan can be
   * submitted. Legacy plans have no `tables[]`, so this is a no-op for them; the
   * element-level presence check (`isNamedPartFilled` WORK_PROGRAMMES) still
   * covers "at least one pillar exists".
   */
  private validateWorkProgrammesRequiredTables(sections: any[]): void {
    for (const section of sections) {
      const pillars = section?.workPrograms;
      if (!Array.isArray(pillars)) {
        continue;
      }
      for (const pillar of pillars) {
        for (const table of pillar?.tables ?? []) {
          if (table?.required && !this.tableHasContentRow(table)) {
            this.throwRequiredNotFilled(
              'Work Programmes table',
              section?.title ?? '',
            );
          }
        }
      }
    }
  }

  /**
   * Section values regardless of storage shape — a plain object (lean read) or
   * a Mongoose `Map` (hydrated doc). Section keys are opaque (template uid) on
   * template plans, so callers must never key off `sectionN`.
   */
  private getSectionValues(sections: unknown): any[] {
    if (!sections) return [];
    if (sections instanceof Map) return [...sections.values()];
    return Object.values(sections);
  }

  private validateOpPlanElementsPart(sections: any[]): void {
    // `entities` is an array Section field, which Mongoose auto-initializes to
    // `[]` on EVERY section — so resolving by "first section where the field is
    // defined" always matches the first section (e.g. Overview), not the one
    // holding the elements. Aggregate the populated entities across all sections
    // instead, and traverse the union.
    const entities = sections.flatMap((s) => s?.entities ?? []);
    if (!entities.length) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.OP_PLAN_ELEMENTS_MISSING,
      );
    }
    const result = this.traverseEntities(entities);
    if (!result.hasActivityStep) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.OP_PLAN_ELEMENTS_NO_ACTIVITY_STEP,
      );
    }
    if (result.missingFields.length) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.OP_PLAN_ELEMENTS_MISSING_FIELDS,
      );
    }
  }

  private validateBudgetPart(sections: any[]): void {
    const section = sections.find((s) => s?.budgetData !== undefined);
    if (!section?.budgetData) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.BUDGET_MISSING,
      );
    }
  }

  private validateManpowerPart(sections: any[]): void {
    // `manpower` is an array Section field auto-initialized to `[]` on every
    // section (same trap as `entities`); resolve by "any section has rows",
    // not "first section where the field is defined".
    const hasManpower = sections.some((s) => s?.manpower?.length);
    if (!hasManpower) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.MANPOWER_MISSING,
      );
    }
  }

  private validateKeyProcessesPart(sections: any[]): void {
    const table = sections.find(
      (s) => s?.keyProcessesTable !== undefined,
    )?.keyProcessesTable;
    if (!table) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.KEY_PROCESSES_MISSING,
      );
    }
    // The Key-Processes column is resolved by header; its plan-side row accessor
    // is the template column uid (materialize maps label→header, uid→accessorKey).
    const accessorKey = table.columns?.find(
      (c: { header?: string; accessorKey?: string }) =>
        c.header === 'Key Processes',
    )?.accessorKey;
    const rows = accessorKey
      ? table.data?.filter((r: Record<string, unknown>) =>
          this.hasRichTextContent(r[accessorKey]),
        )
      : undefined;
    if (!rows?.length) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.KEY_PROCESSES_INVALID,
      );
    }
  }

  private validateSection1(document: any): void {
    const s = document.sections?.section1;
    if (!s) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_1_NOT_FOUND,
      );
    }

    const subsection = s.content?.filter(
      (c) => c.type === 'subsection' && this.hasText(c),
    );
    const description = s.content?.filter(
      (c) => c.type === 'description' && this.hasText(c),
    );

    if (!subsection?.length || !description?.length) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_1_CONTENT_NOT_VALID,
      );
    }
  }

  private validateSection2(document: any, requireContent = false): void {
    const s = document.sections?.section2;
    if (!s) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_2_NOT_FOUND,
      );
    }

    // NOTE: disabled due to OP structure change
    // const subsection = s.content?.filter(
    //   (c) => c.type === 'subsection' && this.hasText(c),
    // );
    // const description = s.content?.filter(
    //   (c) => c.type === 'description' && this.hasText(c),
    // );

    // if (!subsection?.length || !description?.length) {
    //   throw new BadRequestException(
    //     OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_2_CONTENT_NOT_VALID,
    //   );
    // }

    if (requireContent && !this.hasWorkProgramContent(s.workPrograms)) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_2_REQUIRED_FOR_SUBSIDIARY_WITH_WORK_PROGRAM,
      );
    }
  }

  private hasWorkProgramContent(workPrograms: any[]): boolean {
    if (!workPrograms?.length) return false;
    // Legacy (2024–2026) fixed tables …
    const LEGACY_TABLE_KEYS = [
      'strategicTable',
      'newProductsTable',
      'fundingStrategiesTable',
    ];
    return workPrograms.some(
      (wp) =>
        LEGACY_TABLE_KEYS.some((tableKey) =>
          this.tableHasContentRow(wp[tableKey]),
        ) ||
        // … and the configurable (2027+) pillar tables (AOP-6181).
        (Array.isArray(wp?.tables) &&
          wp.tables.some((table: any) => this.tableHasContentRow(table))),
    );
  }

  private validateSection3(document: any): void {
    const s = document.sections?.section3;
    if (!s) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_3_NOT_FOUND,
      );
    }

    const table = s.keyProcessesTable?.data;
    const rows = table?.filter(
      (r: IKeyProcessesTableRow) =>
        r.uid && this.hasRichTextContent(r.keyProcesses),
    );
    if (!rows?.length) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_3_TABLE_DATA_NOT_VALID,
      );
    }
  }

  private validateSection4(document: any): void {
    const s = document.sections?.section4;
    if (!s) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_4_NOT_FOUND,
      );
    }
    if (!s.entities?.length) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_4_ENTITIES_NOT_FOUND,
      );
    }

    const result = this.traverseEntities(s.entities);
    if (!result.hasActivityStep) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_4_ACTIVITY_NOT_FOUND,
      );
    }

    // NOTE: may be expanded to additionally check activity and objective ids relevance in Postgres
    // use `result.activityIds` and `result.objectiveIds` to check against existing ids

    // NOTE: Temporarily disabled
    // NOTE: may be expanded to throw error on each invalid node
    // if (result.invalidBudgetNodes.length) {
    //   throw new BadRequestException(
    //     OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_4_BUDGET_NOT_VALID,
    //   );
    // }

    // NOTE: may be expanded to throw error on each invalid node
    if (result.missingFields.length) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_4_MISSING_FIELDS,
      );
    }
  }

  private validateSection5(document: any): void {
    // @TODO: Update to section5 after refactoring
    const s = document.sections?.section6;
    if (!s) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_5_NOT_FOUND,
      );
    }
    if (!s.manpower?.length) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_5_MANPOWER_NOT_FOUND,
      );
    }
  }

  private validateSection6(document: any): void {
    // @TODO: Update to section6 after refactoring
    const s = document.sections?.section7;
    if (!s) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_6_NOT_FOUND,
      );
    }
  }

  private validateSection7(document: any): void {
    // @TODO: Update to section7 after refactoring
    const s = document.sections?.section8;
    if (!s) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_7_NOT_FOUND,
      );
    }
    // Resolve through `tables[]` first: once AOP-6971's migration has run, a
    // legacy plan carries its Risks table there, the editor binds its rows to
    // that entry, and `table` stops being updated — reading it directly would
    // gate submission on stale rows.
    const table = this.resolveSectionTable(s)?.data;
    const rows = table?.filter(
      (r: any) =>
        this.hasRichTextContent(r.risks) &&
        this.hasRichTextContent(r.mitigants),
    );
    if (!rows?.length) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_7_TABLE_DATA_NOT_VALID,
      );
    }
  }

  private hasRichTextContent(value: unknown): boolean {
    if (typeof value === 'string') {
      return value.trim() !== '';
    }
    if (value && typeof value === 'object') {
      const richText = value as IRichTextValue;
      if (!richText.root?.children?.length) return false;
      return richText.root.children.some((child) =>
        this.hasTextInItem(child as TRichTextItem),
      );
    }
    return false;
  }

  private parseValue(value: ItemWithValue['value']): IRichTextValue | null {
    if (typeof value === 'string') {
      try {
        return JSON.parse(value) as IRichTextValue;
      } catch {
        return null;
      }
    }

    if (value && typeof value === 'object') {
      return value as IRichTextValue;
    }

    return null;
  }

  private hasText(item: ItemWithValue): boolean {
    const value = this.parseValue(item.value);
    if (!value?.root?.children?.length) {
      return false;
    }

    return value.root.children.some((child) => this.hasTextInItem(child));
  }

  private hasTextInItem(item?: TRichTextItem): boolean {
    if (!item) {
      return false;
    }

    if (item.type === 'text') {
      const textItem = item as IRichTextTextItem;
      return !!textItem.text?.trim();
    }

    const elementItem = item as RichTextElementItem;
    if (!elementItem.children?.length) {
      return false;
    }

    return elementItem.children.some((child) => this.hasTextInItem(child));
  }

  private traverseEntities(
    nodes: IOperationPlanValidationEntityNode[],
  ): IOperationPlanValidationEntityTraverseResult {
    const result = {
      hasActivityStep: false,
      activityIds: new Set<number>(),
      objectiveIds: new Set<number>(),
      invalidBudgetNodes: [] as IOperationPlanValidationEntityNode[],
      missingFields: [] as string[],
    };

    function check(
      node: IOperationPlanValidationEntityNode,
      parent?: IOperationPlanValidationEntityNode,
    ) {
      checkMandatory(node, result);
      if (
        parent?.type === EOperationPlanSubsectionEntityType.ACTIVITY &&
        node.type === EOperationPlanSubsectionEntityType.STEP
      ) {
        result.hasActivityStep = true;
      }

      if (
        node.type === EOperationPlanSubsectionEntityType.ACTIVITY &&
        node.item?.id
      ) {
        result.activityIds.add(node.item.id);
      }

      if (node.objective?.id) {
        result.objectiveIds.add(node.objective.id);
      }

      if (node.children?.length) {
        const sum = node.children.reduce((acc, c) => acc + (c.budget || 0), 0);
        if (node.budget !== undefined && node.budget !== sum) {
          result.invalidBudgetNodes.push(node);
        }
      }

      node.children?.forEach((child) => check(child, node));
    }

    function checkMandatory(
      node: IOperationPlanValidationEntityNode,
      result: IOperationPlanValidationEntityTraverseResult,
    ) {
      const missing: string[] = [];
      if (!node.type) missing.push('type');
      if (node.type === EOperationPlanSubsectionEntityType.UNIT) return;
      if (node.type === EOperationPlanSubsectionEntityType.DEPARTMENT) return;

      if (node.type !== EOperationPlanSubsectionEntityType.STEP) {
        if (node.budget == null) missing.push('budget');
        if (!node.item?.id) missing.push('item.id');
        if (!node.item?.name) missing.push('item.name');
        if (!node.objective?.id) missing.push('objective.id');
        if (!node.objective?.name) missing.push('objective.name');
        if (!node.tierTrackingLevel?.length) missing.push('tierTrackingLevel');
      }

      if (node.type === EOperationPlanSubsectionEntityType.STEP) {
        if (node.description?.trim() === '') missing.push('description');
        if (node.manpower?.length === 0) missing.push('manpower');
        if (node.outcomes?.trim() === '') missing.push('outcomes');
        if (!node.timeline) missing.push('timeline');
        if (!node.measure) missing.push('measure');
        if (
          !node.targetCurrency &&
          (!node.targetDate || node.targetDate?.trim() === '') &&
          !node.targetNumber &&
          !node.targetPercentage &&
          node.targetText?.trim() === ''
        ) {
          missing.push('measure target');
        }
        if (!node.tierTrackingLevel?.length) missing.push('tierTrackingLevel');
        if (node.tracking?.trim() === '') missing.push('tracking');
        if (node.plannedTime === undefined || node.plannedTime === null)
          missing.push('plannedTime');
        if (!node.plannedTimeUnit) missing.push('plannedTimeUnit');
      }

      if (missing.length) {
        result.missingFields.push(
          `${node.type} missing fields: ${missing.join(', ')}`,
        );
      }
    }

    nodes.forEach((node) => check(node));
    return result;
  }
}
