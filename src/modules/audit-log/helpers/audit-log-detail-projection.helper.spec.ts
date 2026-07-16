import { EDepartmentType } from '../../../common/enums/department';
import { EAuditAction } from '../enums/audit-action.enum';
import { EAuditEntity } from '../enums/audit-entity.enum';
import {
  formatAffectedAreaLabelForExport,
  projectAuditLogDetails,
  resolveAuditAffectedArea,
} from './audit-log-detail-projection.helper';
import {
  IAuditLogActor,
  ISeqAuditLogProperties,
} from '../interfaces/seq.interface';

const actor: IAuditLogActor = {
  id: 1,
  fullName: 'Jane Admin',
  email: 'jane@example.com',
  role: 'Platform Administrator',
};

function findChange(
  details: Record<string, unknown>,
  field: string,
): { field: string; oldValue: unknown; newValue: unknown } | undefined {
  const changes = (details.changes ?? []) as Array<{
    field: string;
    oldValue: unknown;
    newValue: unknown;
  }>;
  return changes.find((c) => c.field === field);
}

describe('audit-log-detail-projection.helper', () => {
  describe('resolveAuditAffectedArea', () => {
    it('returns "management unit" for a Management Unit department', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.DEPARTMENT,
        actionType: EAuditAction.UPDATE,
        snapshot: { type: EDepartmentType.MANAGEMENT_UNIT },
      };
      expect(resolveAuditAffectedArea(props)).toBe('management unit');
    });

    it('returns "department" for a regular department', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.DEPARTMENT,
        actionType: EAuditAction.UPDATE,
        snapshot: { type: EDepartmentType.DEPARTMENT },
      };
      expect(resolveAuditAffectedArea(props)).toBe('department');
    });

    it('labels op_plan_template as Operational Plan Template', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.OP_PLAN_TEMPLATE,
        actionType: EAuditAction.CREATE,
      };
      const slug = resolveAuditAffectedArea(props);
      expect(slug).toBe('operational plan template');
      expect(formatAffectedAreaLabelForExport(slug)).toBe(
        'Operational Plan Template',
      );
    });
  });

  describe('division/department change labels', () => {
    it('labels canHasAnOpPlan and workProgramContribution for division', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.DIVISION,
        actionType: EAuditAction.UPDATE,
        snapshot: { shortName: 'DIV', fullName: 'Division' },
        changes: [
          { field: 'canHasAnOpPlan', oldValue: true, newValue: false },
          {
            field: 'workProgramContribution',
            oldValue: 'WP1',
            newValue: 'WP1, WP2',
          },
        ],
      };
      const details = projectAuditLogDetails({ props, actor });
      expect(
        findChange(details, 'Does this division have an OP Plan?'),
      ).toMatchObject({ oldValue: 'Yes', newValue: 'No' });
      expect(
        findChange(
          details,
          'Does this division contribute to the Work Programme Initiatives and Activities?',
        ),
      ).toMatchObject({ oldValue: 'WP1', newValue: 'WP1, WP2' });
    });

    it('labels canHasAnOpPlan for department', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.DEPARTMENT,
        actionType: EAuditAction.UPDATE,
        snapshot: { shortName: 'DEP', fullName: 'Department' },
        changes: [{ field: 'canHasAnOpPlan', oldValue: false, newValue: true }],
      };
      const details = projectAuditLogDetails({ props, actor });
      expect(
        findChange(details, 'Does this department have an OP Plan?'),
      ).toBeDefined();
    });
  });

  describe('op plan template change area/type', () => {
    it('passes the change area (field) and change type through verbatim', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.OP_PLAN_TEMPLATE,
        actionType: EAuditAction.UPDATE,
        snapshot: { templateName: 'T' },
        changes: [
          {
            field: 'Section: bla bla section {Current Year}',
            changeType: 'Add',
            oldValue: '-',
            newValue: '-',
          },
          {
            field: 'Template Name',
            changeType: 'Update',
            oldValue: 'Old',
            newValue: 'New',
          },
        ],
      };
      const details = projectAuditLogDetails({ props, actor });
      const changes = (details.changes ?? []) as Array<{
        field: string;
        changeType?: string;
        oldValue: unknown;
        newValue: unknown;
      }>;
      // Not humanized/mangled, and the change type survives as its own field.
      expect(changes).toEqual([
        {
          field: 'Section: bla bla section {Current Year}',
          changeType: 'Add',
          oldValue: '-',
          newValue: '-',
        },
        {
          field: 'Template Name',
          changeType: 'Update',
          oldValue: 'Old',
          newValue: 'New',
        },
      ]);
    });
  });

  describe('boolean change values', () => {
    it('maps true/false to Yes/No in the changes table', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.DEPARTMENT,
        actionType: EAuditAction.UPDATE,
        snapshot: { shortName: 'DEP', fullName: 'Department' },
        changes: [{ field: 'canHasAnOpPlan', oldValue: false, newValue: true }],
      };
      const details = projectAuditLogDetails({ props, actor });
      expect(
        findChange(details, 'Does this department have an OP Plan?'),
      ).toMatchObject({ oldValue: 'No', newValue: 'Yes' });
    });
  });

  describe('project responsible in snapshot', () => {
    const projectSnapshot = {
      name: 'ks - test project',
      responsibleEntityShortName: 'ApprovalDateForDivi',
      linkedParentLabel: 'Initiative: ks - test initiative',
    };

    it.each([EAuditAction.CREATE, EAuditAction.UPDATE, EAuditAction.DELETE])(
      'includes responsible on %s',
      (actionType) => {
        const props: ISeqAuditLogProperties = {
          entityType: EAuditEntity.PROJECT,
          actionType,
          entityName: projectSnapshot.name,
          snapshot: projectSnapshot,
        };
        const details = projectAuditLogDetails({ props, actor });
        const snapshot = details.snapshot as Record<string, unknown>;
        expect(snapshot.responsible).toBe('ApprovalDateForDivi');
      },
    );
  });

  describe('work entity linkedTo', () => {
    it('keeps the Linked to change on update', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.PROGRAMME,
        actionType: EAuditAction.UPDATE,
        entityName: 'My Programme',
        changes: [
          {
            field: 'linkedTo',
            oldValue: null,
            newValue: 'Initiative: Parent A',
          },
        ],
      };
      const details = projectAuditLogDetails({ props, actor });
      expect(findChange(details, 'Linked to')).toMatchObject({
        newValue: 'Initiative: Parent A',
      });
    });

    it('shows Linked To in the delete snapshot', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.PROGRAMME,
        actionType: EAuditAction.DELETE,
        snapshot: {
          name: 'My Programme',
          linkedParentLabel: 'Initiative: Parent A',
        },
      };
      const details = projectAuditLogDetails({ props, actor });
      const snapshot = details.snapshot as Record<string, unknown>;
      expect(snapshot.linkedTo).toBe('Initiative: Parent A');
    });

    it('labels linkedItems as "Linked items" on update', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.INITIATIVE,
        actionType: EAuditAction.UPDATE,
        entityName: 'My Initiative',
        changes: [
          {
            field: 'linkedItems',
            oldValue: 'Programme A',
            newValue: 'Programme A, Programme B',
          },
        ],
      };
      const details = projectAuditLogDetails({ props, actor });
      expect(findChange(details, 'Linked items')).toMatchObject({
        oldValue: 'Programme A',
        newValue: 'Programme A, Programme B',
      });
    });
  });

  describe('FILE details', () => {
    it('projects opPlan and file in snapshot', () => {
      const props = {
        entityType: EAuditEntity.FILE,
        actionType: EAuditAction.UPLOAD,
        entityName: 'FY26 Plan',
        opPlanTitle: 'FY26 Plan',
        fileName: 'report.pdf',
      } as ISeqAuditLogProperties;
      const details = projectAuditLogDetails({ props, actor });
      const snapshot = details.snapshot as Record<string, unknown>;
      expect(snapshot.opPlan).toBe('FY26 Plan');
      expect(snapshot.file).toBe('report.pdf');
    });

    it('backfills file from legacy entityName when opPlanTitle is absent', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.FILE,
        actionType: EAuditAction.UPLOAD,
        entityName: 'legacy-file.pdf',
      };
      const details = projectAuditLogDetails({ props, actor });
      const snapshot = details.snapshot as Record<string, unknown>;
      expect(snapshot.file).toBe('legacy-file.pdf');
    });
  });

  describe('subsidiary change labels', () => {
    it('labels canHasAnOpPlan for subsidiary', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.SUBSIDIARY,
        actionType: EAuditAction.UPDATE,
        snapshot: { shortName: 'SUB', fullName: 'Subsidiary' },
        changes: [{ field: 'canHasAnOpPlan', oldValue: true, newValue: false }],
      };
      const details = projectAuditLogDetails({ props, actor });
      expect(
        findChange(details, 'Does this subsidiary have an OP Plan?'),
      ).toMatchObject({ oldValue: 'Yes', newValue: 'No' });
    });
  });

  describe('archiving settings', () => {
    it('projects archiving period changes on UPDATE', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.ARCHIVING_SETTINGS,
        actionType: EAuditAction.UPDATE,
        changes: [{ field: 'archivingPeriod', oldValue: '3', newValue: '5' }],
      };
      const details = projectAuditLogDetails({ props, actor });
      expect(findChange(details, 'Archiving period')).toMatchObject({
        oldValue: '3',
        newValue: '5',
      });
    });

    it('synthesizes archiving period changes for legacy update_archiving_settings', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.ARCHIVING_SETTINGS,
        actionType: EAuditAction.UPDATE_ARCHIVING_SETTINGS,
        snapshot: { previousValue: '3', newValue: '5' },
      };
      const details = projectAuditLogDetails({ props, actor });
      expect(findChange(details, 'Archiving period')).toMatchObject({
        oldValue: '3',
        newValue: '5',
      });
    });
  });

  describe('progress reporting details', () => {
    it('uses activityName from snapshot instead of step entityName', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.PROGRESS_REPORTING,
        actionType: EAuditAction.COMPLETE_ACTIVITY,
        entityName: 'Step title should not show',
        snapshot: {
          activityName: 'Parent Activity',
          parentActivityName: 'Key Activity Parent',
        },
      };
      const details = projectAuditLogDetails({ props, actor });
      const snapshot = details.snapshot as Record<string, unknown>;
      expect(snapshot.name).toBe('Parent Activity');
      expect(snapshot.parentActivity).toBe('Key Activity Parent');
    });
  });

  describe('actor designation', () => {
    it('includes designation under actionPerformedBy', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.USER,
        actionType: EAuditAction.UPDATE,
      };
      const details = projectAuditLogDetails({
        props,
        actor: { ...actor, designation: 'BA - Dep1' },
      });
      const performedBy = details.actionPerformedBy as Record<string, unknown>;
      expect(performedBy.designation).toBe('BA - Dep1');
    });
  });

  describe('measure / objective readable changes', () => {
    it('keeps a readable Target type change', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.MEASURE,
        actionType: EAuditAction.UPDATE,
        snapshot: { measureId: 'M-1', measureName: 'Measure' },
        changes: [
          { field: 'targetType', oldValue: 'Number', newValue: 'Currency' },
        ],
      };
      const details = projectAuditLogDetails({ props, actor });
      expect(findChange(details, 'Target type')).toMatchObject({
        oldValue: 'Number',
        newValue: 'Currency',
      });
    });

    it('keeps a readable Tier change', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.OBJECTIVE,
        actionType: EAuditAction.UPDATE,
        entityName: 'My Objective',
        changes: [{ field: 'tier', oldValue: 'Tier 1', newValue: 'Tier 2' }],
      };
      const details = projectAuditLogDetails({ props, actor });
      expect(findChange(details, 'Tier')).toMatchObject({
        oldValue: 'Tier 1',
        newValue: 'Tier 2',
      });
    });
  });
});
