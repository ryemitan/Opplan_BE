import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { buildSectionArrayRepairs } from './20260816-null-spurious-section-arrays.dcr';

/**
 * The DCR nulls the `entities` / `manpower` arrays Mongoose fabricated on every
 * section, so the presence-based resolvers stop matching the first section. The
 * whole risk is the owner-detection decision table — these cover it.
 */
describe('buildSectionArrayRepairs (section array defaults DCR)', () => {
  const activity = () => ({ uid: 'act-1', type: 4, children: [] });

  it('nulls the fabricated arrays on every non-owner section', () => {
    const repairs = buildSectionArrayRepairs({
      'uid-overview': { entities: [], manpower: [] },
      'uid-elements': { entities: [activity()], manpower: [] },
      'uid-manpower': { entities: [], manpower: [{ id: 1 }] },
    });

    expect(repairs).toEqual({
      'sections.uid-overview.entities': null,
      'sections.uid-overview.manpower': null,
      'sections.uid-elements.manpower': null,
      'sections.uid-manpower.entities': null,
    });
  });

  it('never touches a populated array', () => {
    const repairs = buildSectionArrayRepairs({
      'uid-elements': { entities: [activity()] },
      'uid-overview': { entities: [] },
    });

    expect(repairs['sections.uid-elements.entities']).toBeUndefined();
    expect(repairs['sections.uid-overview.entities']).toBeNull();
  });

  it('falls back to requiredParts when the owner holds no rows yet', () => {
    // A freshly created plan: every section carries `[]`, so only the template's
    // stamp can name the owner.
    const repairs = buildSectionArrayRepairs({
      'uid-overview': { entities: [] },
      'uid-elements': {
        entities: [],
        requiredParts: [ETemplateItemType.OP_PLAN_ELEMENTS],
      },
    });

    expect(repairs).toEqual({ 'sections.uid-overview.entities': null });
  });

  it('resolves the manpower owner by its template manpowerTable', () => {
    const repairs = buildSectionArrayRepairs({
      'uid-overview': { manpower: [] },
      'uid-manpower': { manpower: [], manpowerTable: { columns: [] } },
    });

    expect(repairs).toEqual({ 'sections.uid-overview.manpower': null });
  });

  it('leaves an ambiguous plan untouched rather than guessing', () => {
    // No rows and no stamp anywhere — nulling an arbitrary section could strip
    // the real owner, so the document is left exactly as it is.
    expect(
      buildSectionArrayRepairs({
        'uid-a': { entities: [], manpower: [] },
        'uid-b': { entities: [], manpower: [] },
      }),
    ).toEqual({});
  });

  it('clears the stale hierarchy the wrong-section publish wrote', () => {
    const repairs = buildSectionArrayRepairs({
      'uid-overview': { entities: [], objectviesActivitiesHierarchy: [] },
      'uid-elements': {
        entities: [activity()],
        objectviesActivitiesHierarchy: [{ id: 1, tierId: 2 }],
      },
    });

    expect(
      repairs['sections.uid-overview.objectviesActivitiesHierarchy'],
    ).toBeNull();
    expect(
      repairs['sections.uid-elements.objectviesActivitiesHierarchy'],
    ).toBeUndefined();
  });

  it('drops an empty hierarchy when no owner can be resolved', () => {
    // An empty hierarchy carries no information, so clearing it is lossless and
    // stops it from shadowing the real one on the next publish.
    expect(
      buildSectionArrayRepairs({
        'uid-a': { objectviesActivitiesHierarchy: [] },
        'uid-b': {},
      }),
    ).toEqual({ 'sections.uid-a.objectviesActivitiesHierarchy': null });
  });

  it('is a no-op on a legacy plan, which already carries explicit nulls', () => {
    expect(
      buildSectionArrayRepairs({
        section1: { entities: null, manpower: null },
        section4: { entities: [activity()], manpower: null },
      }),
    ).toEqual({});
  });

  it('is idempotent — a repaired plan yields no further changes', () => {
    const repaired = {
      'uid-overview': { entities: null, manpower: null },
      'uid-elements': { entities: [activity()], manpower: null },
    };

    expect(buildSectionArrayRepairs(repaired)).toEqual({});
  });

  it('handles a document with no sections', () => {
    expect(buildSectionArrayRepairs(undefined)).toEqual({});
    expect(buildSectionArrayRepairs({})).toEqual({});
  });
});
