import {
  normalizeEntitiesStage,
  normalizeObjectivesHierarchyStage,
} from './section-aggregation.util';

/**
 * These are static MongoDB aggregation stages, so the unit test guards the
 * parity-critical invariants rather than executing the pipeline:
 *  - each stage writes back to the LEGACY path the existing pipeline body reads
 *    (a wrong target would silently break parity), and
 *  - each resolves by scanning the whole `sections` map (not a fixed key).
 * End-to-end correctness is covered by output-parity checks on real data.
 */
describe('section-aggregation.util normalize stages', () => {
  const cases = [
    {
      name: 'entities',
      stage: normalizeEntitiesStage,
      targetPath: 'sections.section4.entities',
      field: 'entities',
    },
    {
      name: 'objectives hierarchy',
      stage: normalizeObjectivesHierarchyStage,
      targetPath: 'sections.section4.objectviesActivitiesHierarchy',
      field: 'objectviesActivitiesHierarchy',
    },
  ];

  it.each(cases)(
    'writes $name back to its legacy fixed path',
    ({ stage, targetPath }) => {
      const keys = Object.keys(stage.$addFields);
      expect(keys).toEqual([targetPath]);
    },
  );

  it.each(cases)(
    'resolves $name by reducing over the whole sections map',
    ({ stage, targetPath, field }) => {
      const expr = (stage.$addFields as Record<string, any>)[targetPath];
      // Reduce over every section, null-safe on a missing/null sections map.
      expect(expr.$reduce.input).toEqual({
        $ifNull: [{ $objectToArray: '$sections' }, []],
      });
      expect(expr.$reduce.initialValue).toEqual([]);
      // Concatenate this section's array for the field (null-safe → []).
      expect(expr.$reduce.in).toEqual({
        $concatArrays: ['$$value', { $ifNull: [`$$this.v.${field}`, []] }],
      });
    },
  );
});
