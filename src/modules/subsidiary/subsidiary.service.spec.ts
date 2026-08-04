import { NotFoundException } from '@nestjs/common';
import { SubsidiaryService } from './subsidiary.service';
import { SUBSIDIARY_ERROR_VOCABULARY } from '../../common/error-vocabularies/subsidiary.error.vocabulary';

/**
 * Unit tests for `SubsidiaryService.findById` — the read path backing the new
 * `GET /v1/subsidiary/:id` route (AOP-6876). The service has many constructor
 * deps but `findById` touches only the repository, so we instantiate via
 * `Object.create(prototype)` and stub the single dependency it uses.
 */
describe('SubsidiaryService.findById', () => {
  const buildService = (findOneResult: unknown) => {
    const service = Object.create(
      SubsidiaryService.prototype,
    ) as SubsidiaryService;
    (service as any).subsidiaryRepository = {
      findOne: jest.fn().mockResolvedValue(findOneResult),
    };
    return service;
  };

  it('returns the mapped subsidiary when it exists', async () => {
    // subsidiaryMapper reads `subsidiary.get({ plain: true })`; an empty
    // roleAssignments list is the no-personnel branch.
    const row = {
      get: () => ({ id: 11, shortName: 'SUB', roleAssignments: [] }),
    };
    const service = buildService(row);

    const result = await service.findById(11);

    expect(result).toMatchObject({ id: 11, shortName: 'SUB' });
  });

  it('throws SUBSIDIARY_NOT_FOUND when the subsidiary does not exist (AOP-6876)', async () => {
    const service = buildService(null);

    await expect(service.findById(999)).rejects.toThrow(
      new NotFoundException(SUBSIDIARY_ERROR_VOCABULARY.SUBSIDIARY_NOT_FOUND),
    );
  });
});
