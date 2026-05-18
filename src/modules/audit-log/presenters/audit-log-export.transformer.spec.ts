import { AuditLogExportTransformer } from './audit-log-export.transformer';
import {
  AuditLogDetailChangesExportFields,
  AuditLogDetailExportFields,
  AuditLogListExportColumns,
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
    affectedArea: EAuditEntity.OBJECTIVE,
    summary: 'Increase Trade',
  };

  it('maps list rows with humanized enums and timezone', () => {
    const row = transformer.toListRow(listItem, 'UTC');

    expect(row[AuditLogListExportColumns.ACTOR_NAME]).toBe('Jane Doe');
    expect(row[AuditLogListExportColumns.ACTOR_EMAIL]).toBe('jane@example.com');
    expect(row[AuditLogListExportColumns.ACTION_TYPE]).toBe('Update');
    expect(row[AuditLogListExportColumns.AFFECTED_AREA]).toBe('Objective');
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
});
