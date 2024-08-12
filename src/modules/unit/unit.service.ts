import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateUnitDto } from './dto/create-unit.dto';
import { UpdateUnitDto } from './dto/update-unit.dto';
import { UnitRepository } from '@modules/unit/repositories/unit.repository';
import { UnitEntity } from '@modules/unit/entities/unit.entity';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { PaginationDto } from '@common/validation/common.dto';
import { UserService } from '@modules/user/user.service';
import { ICreateDbUnitInput } from '@modules/unit/interfaces/create-db-unit-input.interface';
import { Association } from '@modules/unit/enums/association.enum';
import { IUpdateDbUnitInput } from '@modules/unit/interfaces/update-db-unit-input.interface';
import { UNIT_ERROR_VOCABULARY } from '@common/error-vocabularies/unit.error.vocabulary';
import { DivisionService } from '@modules/division/division.service';
import { DepartmentService } from '@modules/department/department.service';
import { ManagementUnitHelper } from '@common/helpers/management.unit.helper';

@Injectable()
export class UnitService {
  constructor(
    private userService: UserService,
    private unitRepository: UnitRepository,
    private divisionService: DivisionService,
    private departmentService: DepartmentService,
    private managementUnitHelper: ManagementUnitHelper,
  ) {}

  async create(dto: CreateUnitDto): Promise<void> {
    await Promise.all([
      this.validateCreateOrUpdateDto(dto),
      this.managementUnitHelper.checkIfShortNameAlreadyUsed(
        dto.shortName,
        this.unitRepository,
      ),
    ]);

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
  }

  async findMany(
    pagination: PaginationDto,
  ): Promise<PaginationOutputEntity<UnitEntity>> {
    return await this.unitRepository
      .findMany(pagination)
      .then(({ rows, count }) => {
        return {
          count,
          rows: rows.map((dbUnit) => UnitEntity.fromDbUnit(dbUnit)),
        };
      });
  }

  async findOne(id: number): Promise<UnitEntity> {
    const dbUnit = await this.unitRepository.findOne(id);

    if (!dbUnit) {
      throw new NotFoundException(UNIT_ERROR_VOCABULARY.UNIT_NOT_FOUND.message);
    }

    return UnitEntity.fromDbUnit(dbUnit);
  }

  async update(id: number, dto: UpdateUnitDto): Promise<void> {
    await Promise.all([
      this.validateCreateOrUpdateDto(dto),
      this.managementUnitHelper.checkIfShortNameAlreadyUsed(
        dto.shortName,
        this.unitRepository,
        id,
      ),
    ]);

    const { fullName, shortName, headOfUnitId, association, associationId } =
      dto;

    const dbDto: IUpdateDbUnitInput = {
      fullName,
      shortName,
      headOfUnitId,
      divisionId: association === Association.Division ? associationId : null,
      departmentId:
        association === Association.Department ? associationId : null,
    };

    await this.unitRepository.update(id, dbDto);
  }

  async delete(id: number): Promise<void> {
    // Check if the unit exists
    await this.findOne(id);

    await this.unitRepository.delete(id);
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
