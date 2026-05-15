import {
  applyAuditLogSearchIndexToProps,
  buildDateRangeClause,
  buildSummarySearchTerms,
  buildSummarySearchText,
  buildTextSearchOrClause,
  escapeSeqLiteral,
  humanizeEnum,
} from './audit-log-search.helper';
import { ELogType } from '../../../common/enums/log-type.enum';
import { ISeqAuditLogProperties } from '../interfaces/seq.interface';

describe('audit-log-search.helper', () => {
  describe('escapeSeqLiteral', () => {
    it('escapes single quotes', () => {
      expect(escapeSeqLiteral("O'Brien")).toBe("O''Brien");
    });
  });

  describe('humanizeEnum', () => {
    it('converts snake_case to title words', () => {
      expect(humanizeEnum('send_for_review')).toBe('Send For Review');
      expect(humanizeEnum('job_title')).toBe('Job Title');
      expect(humanizeEnum('platform_administrator')).toBe(
        'Platform Administrator',
      );
    });
  });

  describe('buildSummarySearchTerms', () => {
    it('includes entityName and whitelisted change old values', () => {
      const terms = buildSummarySearchTerms('New Name', [
        {
          field: 'name',
          oldValue: 'Old Name',
          newValue: 'New Name',
        },
        {
          field: 'email',
          oldValue: 'a@b.com',
          newValue: 'c@d.com',
        },
      ]);

      expect(terms).toEqual(expect.arrayContaining(['New Name', 'Old Name']));
      expect(terms).not.toContain('a@b.com');
    });

    it('does not include newValue from changes', () => {
      const terms = buildSummarySearchTerms('Current', [
        {
          field: 'name',
          oldValue: 'Previous',
          newValue: 'Only In NewValue',
        },
      ]);
      expect(terms).not.toContain('Only In NewValue');
      expect(terms).toContain('Previous');
    });

    it('deduplicates terms', () => {
      const terms = buildSummarySearchTerms('Same', [
        { field: 'name', oldValue: 'Same', newValue: 'Same' },
      ]);
      expect(terms).toEqual(['Same']);
    });
  });

  describe('buildSummarySearchText', () => {
    it('joins terms with spaces', () => {
      expect(buildSummarySearchText(['Old Name', 'New Name'])).toBe(
        'Old Name New Name',
      );
    });
  });

  describe('applyAuditLogSearchIndexToProps', () => {
    it('sets summarySearchText and actorRoleDisplay', () => {
      const props: ISeqAuditLogProperties & { auditLogType: string } = {
        auditLogType: ELogType.AUDIT_LOG,
        entityName: 'New Title',
        actorRoles: ['platform_administrator', 'division_administrator'],
      };

      applyAuditLogSearchIndexToProps(props, {
        changes: [
          { field: 'title', oldValue: 'Old Title', newValue: 'New Title' },
        ],
      });

      expect(props.summarySearchTerms).toEqual(
        expect.arrayContaining(['New Title', 'Old Title']),
      );
      expect(props.summarySearchText).toBe('New Title Old Title');
      expect(props.actorRoleDisplay).toBe(
        'Platform Administrator, Division Administrator',
      );
    });
  });

  describe('buildTextSearchOrClause', () => {
    it('includes actor, summary, and changes oldValue clauses', () => {
      const clause = buildTextSearchOrClause('ops');
      expect(clause).toContain("Contains(@Properties.actorFullName, 'ops') ci");
      expect(clause).toContain("Contains(@Properties.actorRoles[?], 'ops') ci");
      expect(clause).toContain(
        "Contains(@Properties.actorRoleDisplay, 'ops') ci",
      );
      expect(clause).toContain("Contains(@Properties.entityName, 'ops') ci");
      expect(clause).toContain(
        "Contains(@Properties.summarySearchText, 'ops') ci",
      );
      expect(clause).toContain(
        "@Properties.summarySearchTerms[?] like '%ops%' ci",
      );
      expect(clause).toContain(
        "@Properties.changes[?].oldValue like '%ops%' ci",
      );
    });

    it('escapes quotes in search term', () => {
      const clause = buildTextSearchOrClause("test's");
      expect(clause).toContain("test''s");
    });

    it('matches action enums by humanized label', () => {
      const clause = buildTextSearchOrClause('review');
      expect(clause).toContain("@Properties.actionType = 'send_for_review'");
    });

    it('matches entity enums by humanized label', () => {
      const clause = buildTextSearchOrClause('job');
      expect(clause).toContain("@Properties.entityType = 'job_title'");
    });

    it('matches actor roles by humanized label', () => {
      const clause = buildTextSearchOrClause('platform');
      expect(clause).toContain(
        "@Properties.actorRoles[?] = 'platform_administrator'",
      );
    });
  });

  describe('buildDateRangeClause', () => {
    it('builds inclusive start and end for date-only values', () => {
      const clause = buildDateRangeClause('2026-05-01', '2026-05-15');
      expect(clause).toContain(
        "@Timestamp >= DateTime('2026-05-01T00:00:00.000Z')",
      );
      expect(clause).toContain(
        "@Timestamp <= DateTime('2026-05-15T23:59:59.999Z')",
      );
    });

    it('returns null when no dates provided', () => {
      expect(buildDateRangeClause()).toBeNull();
    });
  });
});
