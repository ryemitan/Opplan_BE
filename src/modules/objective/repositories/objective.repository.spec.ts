import { Op } from 'sequelize';
import { ObjectiveRepository } from './objective.repository';

/**
 * AOP-1234 Phase 4 — the PA objective list read-scoping (`getObjectiveIdsByDivisions`)
 * was genericized from the hardcoded Tier-2 id (6) to the org-level rung id set
 * resolved via `ObjectiveTierResolver`. The Cluster-rung read path
 * (`getObjectiveIdsByTierIds`) is owned by AOP-6922 and covered there.
 *
 * Focused method tests via prototype instantiation — only the model the method
 * touches is stubbed.
 */
const makeRepo = () => {
  const repo: ObjectiveRepository = Object.create(
    ObjectiveRepository.prototype,
  );
  const objectiveToDivisionModel = { findAll: jest.fn().mockResolvedValue([]) };
  (repo as any).objectiveToDivisionModel = objectiveToDivisionModel;
  return { repo, objectiveToDivisionModel };
};

describe('ObjectiveRepository — org-level read scoping (AOP-1234 P4)', () => {
  describe('getObjectiveIdsByDivisions', () => {
    it('scopes objective list by org-level tier set', async () => {
      // Division rung spans the legacy id 6 plus a new Division tier (id 30).
      const { repo, objectiveToDivisionModel } = makeRepo();
      objectiveToDivisionModel.findAll.mockResolvedValue([{ objectiveId: 7 }]);

      const ids = await (repo as any).getObjectiveIdsByDivisions([10], [6, 30]);

      expect(ids).toEqual([7]);
      const arg = objectiveToDivisionModel.findAll.mock.calls[0][0];
      expect(arg.include[0].where.tierId[Op.in]).toEqual([6, 30]);
      expect(arg.include[0].required).toBe(true);
    });

    it('omits the tier include when no rung ids are supplied', async () => {
      const { repo, objectiveToDivisionModel } = makeRepo();
      objectiveToDivisionModel.findAll.mockResolvedValue([{ objectiveId: 9 }]);

      await (repo as any).getObjectiveIdsByDivisions([10]);

      const arg = objectiveToDivisionModel.findAll.mock.calls[0][0];
      expect(arg.include).toEqual([]);
    });
  });
});
