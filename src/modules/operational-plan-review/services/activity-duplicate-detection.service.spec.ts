import { ActivityDuplicateDetectionService } from './activity-duplicate-detection.service';

/**
 * Unit tests for the entities-section resolution in duplicate detection
 * (AOP-6706 downstream-reader refactor). `extractSteps` must locate the
 * entities section by **presence** via `getEntitiesSection`, not by a hardcoded
 * `section4` key — so a template-driven plan whose entities live under an
 * opaque key still yields its steps. The Sequelize repos/models are unused by
 * `extractSteps`, so a bare service with stub deps is enough.
 */
describe('ActivityDuplicateDetectionService — extractSteps entities resolution', () => {
  const service = new ActivityDuplicateDetectionService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

  // `extractSteps` is private; reach it via a cast (codebase convention).
  const extractSteps = (plan: unknown) =>
    (
      service as unknown as {
        extractSteps: (p: unknown) => Array<{
          id: number;
          description: string;
          activityName: string;
        }>;
      }
    ).extractSteps(plan);

  /** One ACTIVITY owning a single STEP — the parent name propagates to the step. */
  const entities = () => [
    {
      type: 'ACTIVITY',
      item: { id: 2, name: 'Owning Activity' },
      children: [
        {
          type: 'STEP',
          item: { id: 42 },
          description: 'Resolved step',
          children: [],
        },
      ],
    },
  ];

  const expectedStep = {
    id: 42,
    description: 'Resolved step',
    activityName: 'Owning Activity',
  };

  it('extracts steps when entities live under an opaque (non-section4) key', () => {
    const plan = {
      sections: {
        intro: { title: 'Intro', content: [] },
        'a1b2c3-opaque': { title: 'OP Plan Elements', entities: entities() },
      },
    };

    // A regression that reverted to `sections['section4'].entities` would find
    // nothing here and return [] — this asserts the presence-based resolution.
    expect(extractSteps(plan)).toEqual([expectedStep]);
  });

  it('still extracts steps under the legacy section4 key', () => {
    const plan = { sections: { section4: { entities: entities() } } };
    expect(extractSteps(plan)).toEqual([expectedStep]);
  });

  it('resolves entities when sections is a Mongoose-style Map', () => {
    const plan = {
      sections: new Map<string, unknown>([
        ['a1b2c3-opaque', { title: 'OP Plan Elements', entities: entities() }],
      ]),
    };
    expect(extractSteps(plan)).toEqual([expectedStep]);
  });

  it('returns no steps when no section carries an entities array', () => {
    const plan = { sections: { misc: { title: 'Misc', content: [] } } };
    expect(extractSteps(plan)).toEqual([]);
  });
});
