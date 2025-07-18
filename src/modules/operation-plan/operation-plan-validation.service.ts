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

@Injectable()
export class OperationPlanValidationService {
  constructor(
    private readonly departmentService: DepartmentService,
    private readonly divisionService: DivisionService,
  ) {}

  async validateOperationPlanForReview(document: any): Promise<void> {
    console.log('Validating operation plan for review', document);

    this.validateGeneralSection(document);
    const oPValidationEntity = await this.getOPEntity(document);

    this.validateSection1(document);
    this.validateSection2(document);
    this.validateSection3(document);
    this.validateSection4(document);
    this.validateSection6(document);
    this.validateSection7(document);
    // section4
    //@TODO: if divisional plan: assignTo ??

    throw new BadRequestException(
      OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.DEBUG_STOP_ERROR,
    );
  }

  private validateGeneralSection(document: any): void {
    if (!document.title || !document.year || !document.entityId) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.GENERAL_SECTION_NOT_VALID,
      );
    }
  }

  private async getOPEntity(
    document: any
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

  private validateSection2(document: any): void {
    const s = document.sections?.section2;
    if (!s) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_2_NOT_FOUND,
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
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_2_CONTENT_NOT_VALID,
      );
    }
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
      (r: IKeyProcessesTableRow) => r.rowId && r.keyProcesses.trim() !== '',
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

    // @TODO: check activity ids result.activityIds
    // use data from const oPValidationEntity = await this.getOPEntity(document);

    // @TODO: check objective ids result.objectiveIds
    // use data from const oPValidationEntity = await this.getOPEntity(document);

    // NOTE: may be expanded to throw error on each invalid node
    if (result.invalidBudgetNodes.length) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_4_BUDGET_NOT_VALID,
      );
    }

    // NOTE: may be expanded to throw error on each invalid node
    if (result.missingFields.length) {
      throw new BadRequestException(
        OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY.SECTION_4_MISSING_FIELDS,
      );
    }

    //@TODO: if divisional plan: assignTo ??
  }

  private validateSection6(document: any): void {
    // @TODO: Update to section5 after refactoring
    const s = document.sections?.section6;
  }

  private validateSection7(document: any): void {}

  private hasText(item: any): boolean {
    const d = item.value?.root?.children?.[0]?.children?.[0];
    return !!(d?.type === 'text' && d.text?.trim());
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
      if (node.type === EOperationPlanSubsectionEntityType.UNIT) return;
      const missing: string[] = [];
      if (node.budget == null) missing.push('budget');
      if (!node.item?.id) missing.push('item.id');
      if (
        !node.item?.name &&
        node.type !== EOperationPlanSubsectionEntityType.STEP
      ) {
        missing.push('item.name');
      }
      if (!node.objective?.id) missing.push('objective.id');
      if (!node.objective?.name) missing.push('objective.name');
      if (!node.tierTrackingLevel?.length) missing.push('tierTrackingLevel');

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
