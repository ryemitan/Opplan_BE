import mongoose from 'mongoose';
import { SectionSchema } from './section.schema';
import {
  getEntitiesSection,
  getManpowerSection,
} from '@modules/operation-plan/utils/section-access.util';

/**
 * The contract that makes `section-access.util.ts` answerable: only the section
 * that OWNS a part carries an array for it. Mongoose auto-initializes a
 * declared array path to `[]` on every document unless a default says
 * otherwise, which is why `entities` / `manpower` carry `default: null` — the
 * presence-based resolvers take the first `Array.isArray` match, so a fabricated
 * `[]` on an earlier section silently steals the resolution.
 *
 * Verified against in-memory models — no DB needed.
 */
describe('Section part resolution — array defaults', () => {
  const SectionModel = mongoose.model('PartResolutionSection', SectionSchema);

  const section = (props: Record<string, unknown> = {}) =>
    new SectionModel({ title: 'Section', ...props }).toObject();

  it('leaves entities and manpower null when the section does not own them', () => {
    const overview = section();

    expect(overview.entities).toBeNull();
    expect(overview.manpower).toBeNull();
    expect(Array.isArray(overview.entities)).toBe(false);
    expect(Array.isArray(overview.manpower)).toBe(false);
  });

  it('keeps the empty array materialization writes on the owning section', () => {
    // Materialization seeds the owner with `[]` — an owner with no rows yet must
    // still be resolvable, so an explicit empty array has to survive.
    const owner = section({ entities: [], manpower: [] });

    expect(Array.isArray(owner.entities)).toBe(true);
    expect(Array.isArray(owner.manpower)).toBe(true);
  });

  it('resolves the owning section on a template plan, not the first one', () => {
    // The regression: opaque template keys with Overview first. Before the null
    // defaults, every section reported `entities: []` and both getters returned
    // `uid-overview`, so publish walked an empty tree.
    const sections = {
      'uid-overview': section({ order: 1 }),
      'uid-elements': section({
        order: 2,
        entities: [{ uid: 'act-1', type: 4, children: [] }],
      }),
      'uid-manpower': section({ order: 3, manpower: [{ id: 1 }] }),
    };

    expect(getEntitiesSection(sections)?.key).toBe('uid-elements');
    expect(getManpowerSection(sections)?.key).toBe('uid-manpower');
  });

  it('still resolves a legacy plan, which nulls non-owners explicitly', () => {
    const sections = {
      section1: section({ order: 1, entities: null }),
      section4: section({
        order: 4,
        entities: [{ uid: 'act-1', type: 4, children: [] }],
      }),
    };

    expect(getEntitiesSection(sections)?.key).toBe('section4');
  });
});
