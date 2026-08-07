import {
  WORK_ENTITY_TYPE_LABELS,
  buildWorkEntitySubstringWhere,
  typeIdsMatchingLabel,
} from './work-entity-substring-search.util';
import { EWorkEntityTypeId } from '../../../common/enums/work-entity.enum';

/**
 * Unit tests for the OP Plan Elements substring search builder (AOP-6903).
 * Type is matched by its display label ("Key Activity") → type id, so a
 * user-typed label with a space still resolves despite the stored code being
 * `KEY-ACTIVITY`.
 */
describe('work-entity substring search', () => {
  describe('typeIdsMatchingLabel', () => {
    it('resolves a partial label to matching type ids', () => {
      expect(typeIdsMatchingLabel('init')).toEqual([
        EWorkEntityTypeId.INITIATIVE,
      ]);
    });

    it('resolves the "Key Activity" label (space, not the KEY-ACTIVITY code)', () => {
      expect(typeIdsMatchingLabel('key activity')).toEqual([
        EWorkEntityTypeId.KEY_ACTIVITY,
      ]);
    });

    it('is case-insensitive and returns [] for no match / blank', () => {
      expect(typeIdsMatchingLabel('PROJECT')).toEqual([
        EWorkEntityTypeId.PROJECT,
      ]);
      expect(typeIdsMatchingLabel('zzz')).toEqual([]);
      expect(typeIdsMatchingLabel('   ')).toEqual([]);
    });

    it('has a label for every EWorkEntityTypeId (no unsearchable type)', () => {
      const enumIds = Object.values(EWorkEntityTypeId).filter(
        (v) => typeof v === 'number',
      );
      expect(Object.keys(WORK_ENTITY_TYPE_LABELS).map(Number).sort()).toEqual(
        (enumIds as number[]).sort(),
      );
    });
  });

  describe('buildWorkEntitySubstringWhere', () => {
    it('matches name, type label, and responsible short name (case-insensitive substring)', () => {
      const result = buildWorkEntitySubstringWhere('Initiative');
      expect(result).not.toBeNull();

      // name + both responsible short names are always searched
      expect(result!.sql).toContain('LOWER(w.name::text) LIKE :searchPattern');
      expect(result!.sql).toContain(
        'LOWER(div."shortName"::text) LIKE :searchPattern',
      );
      expect(result!.sql).toContain(
        'LOWER(dep."shortName"::text) LIKE :searchPattern',
      );
      // type label "Initiative" resolves to a typeId IN clause
      expect(result!.sql).toContain('w."typeId" IN (:typeIds)');

      expect(result!.replacements.searchPattern).toBe('%initiative%');
      expect(result!.replacements.typeIds).toEqual([
        EWorkEntityTypeId.INITIATIVE,
      ]);
    });

    it('omits the typeId clause when the term matches no type label', () => {
      const result = buildWorkEntitySubstringWhere('acme');
      expect(result).not.toBeNull();
      expect(result!.sql).not.toContain('typeId');
      expect(result!.replacements.typeIds).toBeUndefined();
      expect(result!.replacements.searchPattern).toBe('%acme%');
    });

    it('returns null for an empty / whitespace term', () => {
      expect(buildWorkEntitySubstringWhere('')).toBeNull();
      expect(buildWorkEntitySubstringWhere('   ')).toBeNull();
    });
  });
});
