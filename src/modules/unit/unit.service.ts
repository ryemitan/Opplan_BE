import {
  forwardRef,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateUnitDto } from './dto/create-unit.dto';
import { UpdateUnitDto } from './dto/update-unit.dto';
import { UnitRepository } from '@modules/unit/repositories/unit.repository';
import { UnitEntity } from '@modules/unit/entities/unit.entity';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { UserService } from '@modules/user/user.service';
import { ICreateDbUnitInput } from '@modules/unit/interfaces/create-db-unit-input.interface';
import { Association } from '@modules/unit/enums/association.enum';
import { IUpdateDbUnitInput } from '@modules/unit/interfaces/update-db-unit-input.interface';
import { UNIT_ERROR_VOCABULARY } from '@common/error-vocabularies/unit.error.vocabulary';
import { DivisionService } from '@modules/division/division.service';
import { DepartmentService } from '@modules/department/department.service';
import { Sequelize } from 'sequelize-typescript';
import { ManagementUnitService } from '@modules/management-unit/management-unit.service';
import { GetUnitByEntityTypeDto } from '@modules/unit/dto/get-unit-by-entity-type.dto';
import { GetUnitListDto } from '@modules/unit/dto/get-unit-list.dto';
import { IDbUnit } from '@modules/unit/interfaces/db-unit.interface';
import { User } from '@common/database/models/user.model';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import {
  buildUnitAuditChanges,
  mergeAuditChanges,
} from '@modules/audit-log/helpers/audit-log-snapshot-diff.helper';

@Injectable()
export class UnitService {
  constructor(
    private userService: UserService,
    private unitRepository: UnitRepository,
    private divisionService: DivisionService,
    private departmentService: DepartmentService,
    private readonly sequelize: Sequelize,
    private readonly managementUnitService: ManagementUnitService,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
  ) {}

  private async buildUnitAuditSnapshotExtras(params: {
    divisionId: number | null;
    departmentId: number | null;
    headOfUnitId: number | null;
  }): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    if (params.divisionId) {
      const d = await this.divisionService.findById(params.divisionId, false);
      if (d?.shortName) {
        out.divisionShortName = d.shortName;
      }
    }
    if (params.departmentId) {
      const dep = await this.departmentService.findById(
        params.departmentId,
        false,
      );
      if (dep?.shortName) {
        out.departmentShortName = dep.shortName;
      }
    }
    if (params.headOfUnitId) {
      const users = await this.userService.findAllByIds([params.headOfUnitId]);
      const u = users[0];
      if (u) {
        out.headOfUnitFullName =
          `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim();
      }
    }
    return out;
  }

  async create(dto: CreateUnitDto, sessionUser?: User): Promise<void> {
    await Promise.all([
      this.validateCreateOrUpdateDto(dto),
      this.managementUnitService.checkIfShortNameAlreadyUsed(dto.shortName),
    ]);

    const transaction = await this.sequelize.transaction();
    try {
      const { fullName, shortName, headOfUnitId, association, associationId } =
        dto;

      const dbDto: ICreateDbUnitInput = {
        fullName,
        shortName,
        headOfUnitId,
        divisionId: association === Association.Division ? associationId : null,
        departmentId:
          association === Association.Department ? associationId : null,
      };

      const created = await this.unitRepository.create(dbDto);
      await this.managementUnitService.saveShortName(shortName, transaction);
      await transaction.commit();

      const snapshotExtras = await this.buildUnitAuditSnapshotExtras({
        divisionId: dbDto.divisionId ?? null,
        departmentId: dbDto.departmentId ?? null,
        headOfUnitId: headOfUnitId ?? null,
      });
      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        const createdId = (created as unknown as { id?: number })?.id ?? 0;
        this.auditLogService.logCreate({
          entityType: EAuditEntity.UNIT,
          entityId: createdId,
          entityName: fullName,
          actor: actorCtx.actor,
          ...(actorCtx.actorRoles?.length
            ? { actorRoles: actorCtx.actorRoles }
            : {}),
          metadata: {
            unitId: createdId || undefined,
            divisionId: dbDto.divisionId ?? undefined,
            departmentId: dbDto.departmentId ?? undefined,
          },
          snapshot: { ...dbDto, ...snapshotExtras },
        });
      }
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(error?.response, error?.status || 500);
    }
  }

  async findMany(
    query: GetUnitListDto,
  ): Promise<PaginationOutputEntity<UnitEntity>> {
    const { search, limit, page, departments, divisions } = query;
    const pagination = { limit, page };

    return await this.unitRepository
      .findMany({ pagination, search, departments, divisions })
      .then(({ rows, count }) => {
        return {
          count,
          rows: rows.map((dbUnit) => UnitEntity.fromDbUnit(dbUnit)),
        };
      });
  }

  async findManyByEntityType(
    query: GetUnitByEntityTypeDto,
    entityId: number,
  ): Promise<PaginationOutputEntity<IDbUnit>> {
    const { page, entityType, limit, search } = query;
    const { count, rows } = await this.unitRepository.findAllByRelatedEntity({
      entityId,
      entityType,
      limit,
      page,
      search,
    });
    const dbEntities = rows.map((unit) => {
      return UnitEntity.fromDbUnit(unit) as unknown as IDbUnit;
    });

    return {
      count,
      rows: dbEntities,
    };
  }

  async findOne(id: number): Promise<UnitEntity> {
    const dbUnit = await this.unitRepository.findOne(id);

    if (!dbUnit) {
      throw new NotFoundException(UNIT_ERROR_VOCABULARY.UNIT_NOT_FOUND.message);
    }

    return UnitEntity.fromDbUnit(dbUnit);
  }

  async findById(id: number, throwError = false) {
    const unit = await this.unitRepository.findOne(id);

    if (!unit && throwError) {
      throw new NotFoundException(UNIT_ERROR_VOCABULARY.UNIT_NOT_FOUND);
    }

    return unit;
  }

  async update(
    id: number,
    dto: UpdateUnitDto,
    sessionUser?: User,
  ): Promise<void> {
    const unit = await this.findById(id, true);
    const before = {
      shortName: unit?.shortName,
      fullName: unit?.fullName,
      headOfUnitId: unit?.headOfUnit?.id ?? null,
      divisionId: unit?.division?.id ?? null,
      departmentId: unit?.department?.id ?? null,
    };
    await this.validateCreateOrUpdateDto(dto);
    const transaction = await this.sequelize.transaction();

    try {
      if (dto.shortName && dto.shortName !== unit.shortName) {
        await this.managementUnitService.checkIfShortNameAlreadyUsed(
          dto.shortName,
        );
        await Promise.all([
          this.managementUnitService.saveShortName(dto.shortName, transaction),
          this.managementUnitService.deleteByShortName(
            unit.shortName,
            transaction,
          ),
        ]);
      }

      const { fullName, shortName, headOfUnitId, association, associationId } =
        dto;

      const dbDto: IUpdateDbUnitInput = {
        fullName,
        shortName,
        headOfUnitId: headOfUnitId ?? null,
        divisionId: association === Association.Division ? associationId : null,
        departmentId:
          association === Association.Department ? associationId : null,
      };

      await this.unitRepository.update(id, dbDto, transaction);
      await transaction.commit();

      const after = {
        shortName: dbDto.shortName ?? before.shortName,
        fullName: dbDto.fullName ?? before.fullName,
        // dbDto fields already encode the intended state (id or null when
        // removed); a `?? before` fallback would hide removals and switches
        // (e.g. Department -> Division) from the audit diff.
        headOfUnitId: dbDto.headOfUnitId,
        divisionId: dbDto.divisionId,
        departmentId: dbDto.departmentId,
      };
      const extrasBefore = await this.buildUnitAuditSnapshotExtras({
        divisionId: before.divisionId ?? null,
        departmentId: before.departmentId ?? null,
        headOfUnitId: before.headOfUnitId ?? null,
      });
      const snapshotExtras = await this.buildUnitAuditSnapshotExtras({
        divisionId: after.divisionId ?? null,
        departmentId: after.departmentId ?? null,
        headOfUnitId: after.headOfUnitId ?? null,
      });
      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        const scalarChanges = this.auditLogService.diffChanges(before, after, [
          'shortName',
          'fullName',
        ]);
        const unitChanges = buildUnitAuditChanges({
          before: {
            divisionId: before.divisionId ?? null,
            departmentId: before.departmentId ?? null,
          },
          after: {
            divisionId: after.divisionId ?? null,
            departmentId: after.departmentId ?? null,
          },
          extrasBefore,
          extrasAfter: snapshotExtras,
        });
        const changes = mergeAuditChanges(scalarChanges, unitChanges);
        this.auditLogService.logUpdate({
          entityType: EAuditEntity.UNIT,
          entityId: id,
          entityName: after.fullName,
          actor: actorCtx.actor,
          ...(actorCtx.actorRoles?.length
            ? { actorRoles: actorCtx.actorRoles }
            : {}),
          metadata: {
            unitId: id,
            divisionId: after.divisionId ?? undefined,
            departmentId: after.departmentId ?? undefined,
          },
          changes,
          snapshot: {
            shortName: after.shortName,
            fullName: after.fullName,
            divisionId: after.divisionId,
            departmentId: after.departmentId,
            headOfUnitId: after.headOfUnitId,
            ...snapshotExtras,
          },
        });
      }
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response ? error.response : error?.message,
        error?.status || 500,
      );
    }
  }

  async delete(id: number, sessionUser?: User): Promise<void> {
    // Check if the unit exists
    const unit = await this.findOne(id);
    const transaction = await this.sequelize.transaction();

    try {
      const result = await this.unitRepository.delete(id, transaction);

      await this.managementUnitService.deleteByShortName(
        unit.shortName,
        transaction,
      );
      await transaction.commit();

      const divisionId =
        unit.association?.associationType === Association.Division
          ? unit.association?.id
          : null;
      const departmentId =
        unit.association?.associationType === Association.Department
          ? unit.association?.id
          : null;
      const headOfUnitId = unit.headOfUnit?.id ?? null;
      const snapshotExtras = await this.buildUnitAuditSnapshotExtras({
        divisionId,
        departmentId,
        headOfUnitId,
      });
      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        this.auditLogService.logDelete({
          entityType: EAuditEntity.UNIT,
          entityId: id,
          entityName: unit.fullName,
          actor: actorCtx.actor,
          ...(actorCtx.actorRoles?.length
            ? { actorRoles: actorCtx.actorRoles }
            : {}),
          metadata: {
            unitId: id,
            divisionId: divisionId ?? undefined,
            departmentId: departmentId ?? undefined,
          },
          snapshot: {
            shortName: unit.shortName,
            fullName: unit.fullName,
            divisionId,
            departmentId,
            headOfUnitId,
            ...snapshotExtras,
          },
        });
      }

      return result;
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response ? error.response : error?.message,
        error?.status || 500,
      );
    }
  }

  private async validateCreateOrUpdateDto(
    dto: CreateUnitDto | UpdateUnitDto,
  ): Promise<boolean> {
    const { headOfUnitId, association, associationId } = dto;
    // Checking if user exists
    if (headOfUnitId) {
      await this.userService.findById(headOfUnitId, true);
    }
    // Checking if division exists
    if (association === Association.Division) {
      await this.divisionService.findById(associationId, true);
    }
    // Checking if department exists
    if (association === Association.Department) {
      await this.departmentService.findById(associationId, true);
    }

    return true;
  }
}
