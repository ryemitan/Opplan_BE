import { HttpException, Injectable, NotFoundException } from '@nestjs/common';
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

@Injectable()
export class UnitService {
  constructor(
    private userService: UserService,
    private unitRepository: UnitRepository,
    private divisionService: DivisionService,
    private departmentService: DepartmentService,
    private readonly sequelize: Sequelize,
    private readonly managementUnitService: ManagementUnitService,
  ) {}

  async create(dto: CreateUnitDto): Promise<void> {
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

      await this.unitRepository.create(dbDto);
      await this.managementUnitService.saveShortName(shortName, transaction);
      await transaction.commit();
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

  async update(id: number, dto: UpdateUnitDto): Promise<void> {
    const unit = await this.findById(id, true);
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
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response ? error.response : error?.message,
        error?.status || 500,
      );
    }
  }

  async delete(id: number): Promise<void> {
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
