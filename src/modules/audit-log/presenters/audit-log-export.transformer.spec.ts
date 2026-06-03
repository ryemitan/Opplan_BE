import { AuditLogExportTransformer } from './audit-log-export.transformer';
import {
  AuditLogDetailChangesExportFields,
  AuditLogDetailExportFields,
  AuditLogDetailPdfSectionTitle,
  AuditLogListExportColumns,
  AuditLogSnapshotTableColumns,
} from './audit-log-export.presenter';
import { EAuditAction } from '../enums/audit-action.enum';
import { EAuditEntity } from '../enums/audit-entity.enum';

describe('AuditLogExportTransformer', () => {
  const transformer = new AuditLogExportTransformer();

  const listItem = {
    id: 'event-1',
    actor: {
      id: 1,
      fullName: 'Jane Doe',
      email: 'jane@example.com',
      role: 'Platform Administrator',
    },
    actionType: EAuditAction.UPDATE,
    dateTime: '2026-05-11T12:00:00.000Z',
    affectedArea: 'objective tier 1',
    summary: 'Increase Trade',
  };

  it('maps list rows with humanized enums and timezone', () => {
    const row = transformer.toListRow(listItem, 'UTC');

    expect(row[AuditLogListExportColumns.ACTOR_NAME]).toBe('Jane Doe');
    expect(row[AuditLogListExportColumns.ACTOR_EMAIL]).toBe('jane@example.com');
    expect(row[AuditLogListExportColumns.ACTION_TYPE]).toBe('Update');
    expect(row[AuditLogListExportColumns.AFFECTED_AREA]).toBe(
      'Objective Tier 1',
    );
    expect(row[AuditLogListExportColumns.SUMMARY]).toBe('Increase Trade');
    expect(row[AuditLogListExportColumns.DATE_AND_TIME]).toContain('2026');
  });

  it('maps detail fields from AuditLogDetailsDto shape', () => {
    const fields = transformer.toDetailFields(
      {
        ...listItem,
        details: {},
        changes: [{ field: 'name', oldValue: 'A', newValue: 'B' }],
      },
      'UTC',
    );

    expect(fields[AuditLogDetailExportFields.ACTION_PERFORMED_BY]).toBe(
      'Jane Doe',
    );
    expect(fields[AuditLogDetailExportFields.ACTOR_ROLE]).toBe(
      'Platform Administrator',
    );
    expect(fields[AuditLogDetailExportFields.ACTION_TYPE]).toBe('Update');
    expect(fields[AuditLogDetailExportFields.SUMMARY]).toBe('Increase Trade');
  });

  it('stringifies object change values', () => {
    const changeRow = transformer.toChangeRow({
      field: 'metadata',
      oldValue: { tier: 1 },
      newValue: { tier: 2 },
    });

    expect(changeRow[AuditLogDetailChangesExportFields.OLD_VALUE]).toBe(
      '{"tier":1}',
    );
    expect(changeRow[AuditLogDetailChangesExportFields.NEW_VALUE]).toBe(
      '{"tier":2}',
    );
  });

  it('uses placeholder for missing optional values', () => {
    const row = transformer.toListRow({
      ...listItem,
      actor: { id: 1, fullName: '' },
      summary: '',
    });

    expect(row[AuditLogListExportColumns.ACTOR_NAME]).toBe('–');
    expect(row[AuditLogListExportColumns.SUMMARY]).toBe('–');
  });

  describe('toDetailPdfSections', () => {
    const deleteDto = {
      id: 'event-066d8d30b28008de3807000000000000',
      actor: {
        id: 1,
        fullName: 'Platform Admin',
        email: 'platform-admin@test.com',
        role: 'platform_administrator',
      },
      actionType: EAuditAction.DELETE,
      dateTime: '2026-05-15T12:46:46.6590000Z',
      affectedArea: EAuditEntity.INITIATIVE,
      summary: 'E2E Initiative VM0MCKO',
      details: {
        actionType: EAuditAction.DELETE,
        actionPerformedBy: {
          fullName: 'Platform Admin',
          email: 'platform-admin@test.com',
          role: 'platform_administrator',
        },
        dateTime: '2026-05-15 15:46:46',
        entityType: EAuditEntity.INITIATIVE,
        entityId: 1,
        entityName: 'E2E Initiative VM0MCKO',
        snapshot: {
          name: 'E2E Initiative VM0MCKO',
          parentId: null,
          typeId: 1,
        },
        application: 'operation-plan-be-test',
        env: 'local',
      },
      metadata: {},
    };

    it('includes snapshot table with Field/Value headers for DELETE', () => {
      const sections = transformer.toDetailPdfSections(deleteDto, 'UTC');
      const snapshotTable = sections.find(
        (s) =>
          s.table?.headers?.[0] === AuditLogSnapshotTableColumns.FIELD &&
          !s.title,
      );

      expect(snapshotTable?.table?.headers).toEqual([
        AuditLogSnapshotTableColumns.FIELD,
        AuditLogSnapshotTableColumns.VALUE,
      ]);
      expect(snapshotTable?.table?.rows).toEqual(
        expect.arrayContaining([
          ['Name', 'E2E Initiative VM0MCKO'],
          ['Parent Id', '–'],
          ['Type Id', '1'],
        ]),
      );
    });

    it('does not include metadata or additional-details sections', () => {
      const sections = transformer.toDetailPdfSections(deleteDto, 'UTC');
      const titles = sections.map((s) => s.title).filter(Boolean);

      expect(titles).not.toContain('Metadata');
      expect(titles).not.toContain('Additional details');
    });

    it('does not include entity id or entity type in core section', () => {
      const sections = transformer.toDetailPdfSections(deleteDto, 'UTC');
      const core = sections[0];
      const labels = core.rows?.map((r) => r.label) ?? [];

      expect(labels).not.toContain('Entity id');
      expect(labels).not.toContain('Entity type');
    });

    it('humanizes raw actor role in core section', () => {
      const sections = transformer.toDetailPdfSections(deleteDto, 'UTC');
      const core = sections[0];

      expect(core.rows).toEqual(
        expect.arrayContaining([
          { label: 'Actor role', value: 'Platform Administrator' },
        ]),
      );
    });

    it('orders snapshot fields with shortName and fullName first', () => {
      const sections = transformer.toDetailPdfSections(
        {
          ...deleteDto,
          details: {
            ...deleteDto.details,
            snapshot: {
              name: 'Alpha',
              shortName: 'SN',
              fullName: 'Full Name Value',
              typeId: 2,
            },
          },
        },
        'UTC',
      );
      const snapshotTable = sections.find(
        (s) =>
          s.table?.headers?.[0] === AuditLogSnapshotTableColumns.FIELD &&
          !s.title,
      );
      const fieldLabels = snapshotTable?.table?.rows?.map((r) => r[0]) ?? [];

      expect(fieldLabels.indexOf('Short Name')).toBeLessThan(
        fieldLabels.indexOf('Full Name'),
      );
      expect(fieldLabels.indexOf('Full Name')).toBeLessThan(
        fieldLabels.indexOf('Name'),
      );
      expect(fieldLabels.indexOf('Name')).toBeLessThan(
        fieldLabels.indexOf('Type Id'),
      );
    });

    it('includes changes table for UPDATE', () => {
      const sections = transformer.toDetailPdfSections(
        {
          ...listItem,
          actionType: EAuditAction.UPDATE,
          details: {},
          changes: [{ field: 'name', oldValue: 'A', newValue: 'B' }],
        },
        'UTC',
      );
      const changes = sections.find(
        (s) => s.title === AuditLogDetailPdfSectionTitle.CHANGES,
      );

      expect(changes?.table?.headers).toEqual(
        Object.values(AuditLogDetailChangesExportFields),
      );
      expect(changes?.table?.rows).toEqual([['name', 'A', 'B']]);
    });

    it('reads changes from details when root changes is absent', () => {
      const sections = transformer.toDetailPdfSections(
        {
          ...listItem,
          details: {
            changes: [{ field: 'status', oldValue: 'draft', newValue: 'live' }],
          },
        },
        'UTC',
      );

      const changes = sections.find(
        (s) => s.title === AuditLogDetailPdfSectionTitle.CHANGES,
      );
      expect(changes?.table?.rows).toHaveLength(1);
    });
  });
});
