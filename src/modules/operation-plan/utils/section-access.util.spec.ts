import {
  findSectionsWith,
  findSingleSectionWith,
  getEntitiesSection,
  getManpowerSection,
  getObjectivesHierarchySection,
  getBudgetSection,
  getKeyProcessesSection,
  getWorkProgramsSection,
} from './section-access.util';

// Minimal section shapes — the resolver only inspects presence of typed fields.
const makeSections = () => ({
  free1: { title: 'Overview', content: [] },
  entitiesSec: { title: 'OP Plan', entities: [{ id: 1 }] },
  manpowerSec: { title: 'Manpower', manpower: [{ unit: { id: 1 } }] },
  budgetSec: { title: 'Budget', budgetData: { revenue: {}, expenditure: {} } },
  keyProcSec: { title: 'Key Processes', keyProcessesTable: { data: [] } },
  wpSec: { title: 'Work Programmes', workPrograms: [{ id: 1 }] },
  hierarchySec: {
    title: 'Alignment',
    objectviesActivitiesHierarchy: [{ id: 9 }],
  },
});

describe('section-access.util', () => {
  describe('on a plain object (lean reads / built objects)', () => {
    const sections = makeSections();

    it('resolves each mandatory part by presence, with its key', () => {
      expect(getEntitiesSection(sections)?.key).toBe('entitiesSec');
      expect(getManpowerSection(sections)?.key).toBe('manpowerSec');
      expect(getBudgetSection(sections)?.key).toBe('budgetSec');
      expect(getKeyProcessesSection(sections)?.key).toBe('keyProcSec');
      expect(getWorkProgramsSection(sections)?.key).toBe('wpSec');
      expect(getObjectivesHierarchySection(sections)?.key).toBe('hierarchySec');
    });

    it('returns the section reference (mutations persist)', () => {
      const resolved = getEntitiesSection(sections);
      expect(resolved?.section).toBe(sections.entitiesSec);
    });
  });

  describe('on a Mongoose-style Map (hydrated documents)', () => {
    it('resolves the same way', () => {
      const sections = new Map(Object.entries(makeSections()));
      expect(getEntitiesSection(sections)?.key).toBe('entitiesSec');
      expect(getBudgetSection(sections)?.key).toBe('budgetSec');
    });
  });

  describe('key-agnostic — works regardless of the map key', () => {
    it('finds entities under an opaque/dynamic key', () => {
      const sections = { free_ab12cd: { title: 'x', entities: [] } };
      expect(getEntitiesSection(sections)?.key).toBe('free_ab12cd');
    });
  });

  describe('absence', () => {
    it('returns null when no section matches', () => {
      const sections = { only: { title: 'x', content: [] } };
      expect(getEntitiesSection(sections)).toBeNull();
      expect(getBudgetSection(sections)).toBeNull();
    });

    it('treats null/undefined sections as empty', () => {
      expect(getEntitiesSection(null)).toBeNull();
      expect(getEntitiesSection(undefined)).toBeNull();
    });

    it('does not match entities when the field is null (not an array)', () => {
      const sections = { sec: { title: 'x', entities: null } };
      expect(getEntitiesSection(sections)).toBeNull();
    });

    it('matches an empty entities array (it is still the entities section)', () => {
      const sections = { sec: { title: 'x', entities: [] } };
      expect(getEntitiesSection(sections)?.key).toBe('sec');
    });
  });

  describe('findSectionsWith / findSingleSectionWith', () => {
    it('findSectionsWith returns all matches', () => {
      const sections = {
        a: { title: 'a', entities: [] },
        b: { title: 'b', content: [] },
        c: { title: 'c', entities: [{ id: 1 }] },
      };
      const matches = findSectionsWith(sections, (s) =>
        Array.isArray(s.entities),
      );
      expect(matches.map((m) => m.key)).toEqual(['a', 'c']);
    });

    it('findSingleSectionWith returns the first match', () => {
      const sections = {
        a: { title: 'a', entities: [] },
        c: { title: 'c', entities: [{ id: 1 }] },
      };
      expect(
        findSingleSectionWith(sections, (s) => Array.isArray(s.entities))?.key,
      ).toBe('a');
    });
  });
});
