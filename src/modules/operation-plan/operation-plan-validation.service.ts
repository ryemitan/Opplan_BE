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
} from '@common/enums/operation-plan.enum';
import { DepartmentService } from '@modules/department/department.service';
import { EOperationPlanValidationEntityType } from './enums/operation-plan-validation.enum';
import { DivisionService } from '@modules/division/division.service';
import {
  ItemWithValue,
  RichTextElementItem,
  TRichTextItem,
  IRichTextTextItem,
  IRichTextValue,
} from '@common/interfaces/operation-plan.interface';
import { InjectModel } from '@nestjs/sequelize';
import { WorkProgramToSubsidiary } from '@common/database/models/work-programs-to-subsidiaries.model';

@Injectable()
export class OperationPlanValidationService {
  constructor(
    private readonly departmentService: DepartmentService,
    private readonly divisionService: DivisionService,
    @InjectModel(WorkProgramToSubsidiary)
    private readonly workProgramToSubsidiary: typeof WorkProgramToSubsidiary,
  ) {}

  async validateOperationPlanForReview(document: any): Promise<void> {
    this.validateGeneralSection(document);
    // NOTE: oPValidationEntity may be used to additionally check activity and objective ids relevance in Postgres
    // const oPValidationEntity = await this.getOPEntity(document);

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

  private async getOPEntity(
    document: any,
  ): Promise<EOperationPlanValidationEntityType> {
    const entityType = document.entityType;
    const entityId = document.entityId;
    // @TODO: Introduce interface here
    let entity: EOperationPlanValidationEntityType;
    switch (entityType) {
      case EOperationPlanEntityType.DEPARTMENT: {
        const department = await this.departmentService.findById(
          entityId,
          true,
        );
        entity = department.divisionId
          ? EOperationPlanValidationEntityType.DEPARTMENT
          : EOperationPlanValidationEntityType.STANDALONE_DEPARTMENT;
        break;
      }
      case EOperationPlanEntityType.DIVISION: {
        const division = await this.divisionService.findById(entityId, true);
        entity = EOperationPlanValidationEntityType.DIVISION;
        break;
      }
      default:
        throw new BadRequestException(
          OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.GENERAL_SECTION_OP_ENTITY_NOT_FOUND,
        );
    }
    return entity;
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
    const TABLE_KEYS = [
      'strategicTable',
      'newProductsTable',
      'fundingStrategiesTable',
    ];
    return workPrograms.some((wp) =>
      TABLE_KEYS.some((tableKey) =>
        wp[tableKey]?.data?.some((row: Record<string, unknown>) =>
          Object.values(row).some((v) => this.hasRichTextContent(v)),
        ),
      ),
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
        r.rowId && this.hasRichTextContent(r.keyProcesses),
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
    const table = s.table?.data;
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
