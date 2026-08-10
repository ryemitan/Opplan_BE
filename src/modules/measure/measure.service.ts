import { Transaction } from 'sequelize';
import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GetMeasureListDto } from '@modules/measure/dto/get-measure-list.dto';
import { MeasureRepository } from '@modules/measure/repositories/measure.repository';
import { MEASURE_ERROR_VOCABULARY } from '@common/error-vocabularies/measure.error.vocabulary';
import { Measure } from '@common/database/models/measure.model';
import { TargetType } from '@common/database/models/target-type.model';
import { ManipulateMeasureDto } from '@modules/measure/dto/manipulate-measure.dto';
import { TargetTypeService } from '@modules/target-type/target-type.service';
import { OperationPlanToMeasureService } from '@modules/operation-plan-to-measure/operation-plan-to-measure.service';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import {
  TMeasureWithHasOPFlag,
  TMeasureWithOPTitles,
} from '@common/types/measure.types';
import { TCreatedResponse } from '@common/types/common.types';
import { OperationPlanComponentService } from '@modules/operation-plan-components/operation-plan-component.service';
import { MeasureToOperationPlan } from '@common/database/models/measure-to-operation-plan.model';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import { User } from '@common/database/models/user.model';

@Injectable()
export class MeasureService {
  constructor(
    private readonly measureRepository: MeasureRepository,
    private readonly targetTypeService: TargetTypeService,
    private readonly operationPlanToMeasureService: OperationPlanToMeasureService,
    private readonly operationPlanService: OperationPlanService,
    private readonly operationPlanComponentService: OperationPlanComponentService,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
  ) {}

  private async resolveTargetTypeName(
    targetTypeId: number,
    nested?: Pick<TargetType, 'title'> | null,
  ): Promise<string | undefined> {
    if (nested?.title) {
      return nested.title;
    }
    const tt = await this.targetTypeService.findById(targetTypeId, true);
    return tt?.title;
  }

  private capitalizeFirst(value?: string | null): string | null {
    if (!value) {
      return null;
    }
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  async findByName(measureName: string, throwError = false): Promise<Measure> {
    const measure = await this.measureRepository.findOneByName(measureName);

    if (measure && throwError) {
      throw new BadRequestException(MEASURE_ERROR_VOCABULARY.DUPLICATE_MEASURE);
    }

    return measure;
  }

  async create(
    createMeasureDto: ManipulateMeasureDto,
    sessionUser?: User,
  ): Promise<TCreatedResponse> {
    const { targetTypeId, measureName } = createMeasureDto;

    const targetType = await this.targetTypeService.findById(targetTypeId);
    await this.findByName(measureName, true);

    const created =
      await this.measureRepository.createMeasure(createMeasureDto);

    const row = await this.measureRepository.findOne(created.id);
    const actorCtx = await this.auditActorContext.forUser(sessionUser);
    if (actorCtx && row) {
      this.auditLogService.logCreate({
        entityType: EAuditEntity.MEASURE,
        entityId: row.id,
        entityName: measureName,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: {},
        snapshot: {
          measureId: row.measureId,
          measureName: row.measureName,
          description: row.description ?? null,
          targetTypeId,
          targetTypeName: targetType.title,
        },
      });
    }

    return created;
  }

  async findAll(
    getMeasureListDto: GetMeasureListDto,
  ): Promise<{ rows: TMeasureWithHasOPFlag[]; count: number }> {
    const { rows, count } =
      await this.measureRepository.findAndCountAllMeasures(getMeasureListDto);

    return {
      rows: rows.map((measure) => {
        const { measureToOperationPlan, ...measureRest } = measure.toJSON();
        return {
          ...measureRest,
          hasOpPlan: !!measureToOperationPlan?.length,
        };
      }),
      count,
    };
  }

  async findById(
    id: number,
    throwError = true,
    transaction?: Transaction,
  ): Promise<TMeasureWithOPTitles> {
    const measure = await this.measureRepository.findOne(id, transaction);

    if (!measure && throwError) {
      throw new NotFoundException(MEASURE_ERROR_VOCABULARY.NOT_FOUND);
    }
    const { measureToOperationPlan, ...measureRest } = measure.toJSON();

    const opTitles: string[] = [];
    if (measureToOperationPlan && measureToOperationPlan.length) {
      opTitles.push(
        ...(await this.operationPlanComponentService.getOPTitlesByIds(
          measureToOperationPlan.map(
            (measureWithOP: MeasureToOperationPlan) =>
              measureWithOP.operationPlanId,
          ),
        )),
      );
    }

    return {
      ...measureRest,
      hasOpPlan: !!measureToOperationPlan?.length,
      opTitles,
    };
  }

  async updateById(
    id: number,
    manipulateMeasureDto: ManipulateMeasureDto,
    sessionUser?: User,
  ): Promise<void> {
    const measureFromDb = await this.findById(id, true);
    const { measureName, targetTypeId } = manipulateMeasureDto;
    const measureToOPArr =
      await this.operationPlanToMeasureService.getAllById(id);

    if (measureToOPArr.length) {
      const opIds = measureToOPArr.map((op) => op.operationPlanId);
      const opNames =
        await this.operationPlanService.findAllOPTitlesByIds(opIds);

      if (measureName !== measureFromDb.measureName) {
        throw new BadRequestException({
          error_code:
            MEASURE_ERROR_VOCABULARY.CAN_NOT_DELETE_MEASURE.error_code,
          message: `${MEASURE_ERROR_VOCABULARY.CAN_NOT_DELETE_MEASURE.message} ${opNames.map((op) => op.title).join(', ')}`,
        });
      }

      if (targetTypeId !== measureFromDb.targetTypeId) {
        throw new BadRequestException({
          error_code:
            MEASURE_ERROR_VOCABULARY.CAN_NOT_DELETE_MEASURE.error_code,
          message: `${MEASURE_ERROR_VOCABULARY.CAN_NOT_DELETE_MEASURE.message} ${opNames.map((op) => op.title).join(', ')}`,
        });
      }
    }

    if (measureName !== measureFromDb.measureName) {
      await this.findByName(measureName, true);
    }

    await this.targetTypeService.findById(targetTypeId);

    await this.measureRepository.updateMeasure(id, manipulateMeasureDto);

    const actorCtx = await this.auditActorContext.forUser(sessionUser);
    if (actorCtx) {
      const afterDescription =
        manipulateMeasureDto.description !== undefined
          ? manipulateMeasureDto.description
          : measureFromDb.description ?? null;
      const before = {
        measureName: measureFromDb.measureName,
        targetTypeId: measureFromDb.targetTypeId,
        description: measureFromDb.description ?? null,
      };
      const after = {
        measureName,
        targetTypeId,
        description: afterDescription,
      };
      const changes = this.auditLogService.diffChanges(before, after, [
        'measureName',
        'targetTypeId',
        'description',
      ]);
      const updatedRow = await this.measureRepository.findOne(id);
      const targetTypeName = await this.resolveTargetTypeName(
        targetTypeId,
        updatedRow?.targetType,
      );
      const targetTypeChange = changes.find(
        (change) => change.field === 'targetTypeId',
      );
      if (targetTypeChange) {
        const oldTargetTypeName = await this.resolveTargetTypeName(
          measureFromDb.targetTypeId,
          measureFromDb.targetType,
        );
        targetTypeChange.field = 'targetType';
        targetTypeChange.oldValue = this.capitalizeFirst(oldTargetTypeName);
        targetTypeChange.newValue = this.capitalizeFirst(targetTypeName);
      }
      this.auditLogService.logUpdate({
        entityType: EAuditEntity.MEASURE,
        entityId: id,
        entityName: measureName ?? measureFromDb.measureName,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: {},
        changes,
        snapshot: {
          measureId: updatedRow?.measureId,
          measureName: measureName ?? measureFromDb.measureName,
          description: updatedRow?.description ?? null,
          targetTypeId,
          targetTypeName,
        },
      });
    }
  }

  async deleteById(id: number, sessionUser?: User): Promise<number> {
    const existing = await this.findById(id, true);
    const measureToOPArr =
      await this.operationPlanToMeasureService.getAllById(id);

    if (measureToOPArr.length) {
      const opIds = measureToOPArr.map((op) => op.operationPlanId);
      const opNames =
        await this.operationPlanService.findAllOPTitlesByIds(opIds);

      throw new BadRequestException({
        error_code: MEASURE_ERROR_VOCABULARY.CAN_NOT_DELETE_MEASURE.error_code,
        message: `${MEASURE_ERROR_VOCABULARY.CAN_NOT_DELETE_MEASURE.message} ${opNames.map((op) => op.title).join(', ')}`,
      });
    }

    const result = await this.measureRepository.deleteById(id);

    const actorCtx = await this.auditActorContext.forUser(sessionUser);
    if (actorCtx) {
      const targetTypeName = await this.resolveTargetTypeName(
        existing.targetTypeId,
        existing.targetType,
      );
      this.auditLogService.logDelete({
        entityType: EAuditEntity.MEASURE,
        entityId: id,
        entityName: existing.measureName,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: {},
        snapshot: {
          measureId: existing.measureId,
          measureName: existing.measureName,
          description: existing.description ?? null,
          targetTypeId: existing.targetTypeId,
          targetTypeName,
        },
      });
    }

    return result;
  }
}
