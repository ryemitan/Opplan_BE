import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/sequelize';
import { DepartmentRepository } from './department.repository';
import { Op } from 'sequelize';
import { Department } from '../../common/database/models/department.model';
import { EDepartmentArchiveFilter } from './enums/department-archive-filter.enum';

/**
 * Guards the AOP-4875 archived-filtering on the division→child-department
 * resolution used by CASL grants, tier-scope and other live-scope callers.
 * The filter is a no-op on data without archived rows, so without this test a
 * regression (dropping `isArchived: false`) would pass the rest of the suite
 * while silently re-opening the live-scope leak.
 */
describe('DepartmentRepository — archived filtering (AOP-4875)', () => {
  let repository: DepartmentRepository;
  const departmentModel = {
    findAll: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
  };

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        DepartmentRepository,
        { provide: getModelToken(Department), useValue: departmentModel },
      ],
    }).compile();
    repository = moduleRef.get<DepartmentRepository>(DepartmentRepository);
    departmentModel.findAll.mockClear();
    departmentModel.count.mockClear();
  });

  it('findAllByDivisionIdsArr excludes archived departments from live scope', async () => {
    await repository.findAllByDivisionIdsArr([1, 2]);

    const [{ where }] = departmentModel.findAll.mock.calls[0];
    expect(where.isArchived).toBe(false);
  });

  // AOP-6910 AC 12.e/12.f — the 3-way filter replaced the binary flag, and the
  // default flipped from "hide archived" to "show everything".

  /** The `isArchived` predicates inside the built `[Op.and]` clause. */
  const archivePredicates = (where: Record<symbol, unknown[]>): unknown[] => {
    const and = (where[Op.and] as Record<string, unknown>[]) ?? [];
    return and.filter((clause) => 'isArchived' in clause);
  };

  describe.each([
    ['findAndCountAllDepartments', (params: object) => params],
    ['countAllDepartments', (params: object) => params],
  ])('%s honors archiveStatus', (method) => {
    const call = (archiveStatus?: EDepartmentArchiveFilter) =>
      method === 'countAllDepartments'
        ? repository.countAllDepartments({
            canGetAllDepartments: true,
            archiveStatus,
          })
        : repository.findAndCountAllDepartments({
            page: 1,
            limit: 10,
            archiveStatus,
          });

    const capturedWhere = () =>
      method === 'countAllDepartments'
        ? departmentModel.count.mock.calls[0][0].where
        : departmentModel.findAll.mock.calls[0][0].where;

    it('applies no isArchived predicate for ALL', async () => {
      await call(EDepartmentArchiveFilter.ALL);
      expect(archivePredicates(capturedWhere())).toHaveLength(0);
    });

    it('applies no isArchived predicate when omitted (defaults to ALL)', async () => {
      await call(undefined);
      expect(archivePredicates(capturedWhere())).toHaveLength(0);
    });

    it('filters to live rows for ACTIVE', async () => {
      await call(EDepartmentArchiveFilter.ACTIVE);
      expect(archivePredicates(capturedWhere())).toEqual([
        { isArchived: false },
      ]);
    });

    it('filters to archived rows for ARCHIVED', async () => {
      await call(EDepartmentArchiveFilter.ARCHIVED);
      expect(archivePredicates(capturedWhere())).toEqual([
        { isArchived: true },
      ]);
    });
  });

  it('count honors archiveStatus', async () => {
    // The count used to hardcode `isArchived: false`, so it disagreed with the
    // rows whenever archived departments were listed. Both must now agree.
    await repository.findAndCountAllDepartments({
      page: 1,
      limit: 10,
      archiveStatus: EDepartmentArchiveFilter.ARCHIVED,
    });
    await repository.countAllDepartments({
      canGetAllDepartments: true,
      archiveStatus: EDepartmentArchiveFilter.ARCHIVED,
    });

    const rowsPredicates = archivePredicates(
      departmentModel.findAll.mock.calls[0][0].where,
    );
    const countPredicates = archivePredicates(
      departmentModel.count.mock.calls[0][0].where,
    );
    expect(countPredicates).toEqual(rowsPredicates);
    expect(countPredicates).toEqual([{ isArchived: true }]);
  });
});
