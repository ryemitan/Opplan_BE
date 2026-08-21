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

    /**
     * AOP-7083: an admin-created tier has an id outside the legacy 5/6/7 map, so
     * the projection has to read the `tierName` the emitter now sends. Without
     * it the Tier row was dropped from the detail view entirely.
     */
    it('labels the tier from the emitted tierName, whatever the id', () => {
      const details = projectAuditLogDetails({
        props: {
          entityType: EAuditEntity.OBJECTIVE,
          actionType: EAuditAction.CREATE,
          entityName: 'My Objective',
          snapshot: {
            name: 'My Objective',
            tierId: 4321,
            tierName: 'UI Check L1',
          },
        },
        actor,
      });

      expect(details.snapshot).toMatchObject({ tier: 'UI Check L1' });
    });

    it('still labels audit rows that carry only a legacy tier id', () => {
      const details = projectAuditLogDetails({
        props: {
          entityType: EAuditEntity.OBJECTIVE,
          actionType: EAuditAction.CREATE,
          entityName: 'My Objective',
          snapshot: { name: 'My Objective', tierId: 6 },
        },
        actor,
      });

      expect(details.snapshot).toMatchObject({ tier: 'Tier 2' });
    });

    it('prefers the emitted name over the legacy id map', () => {
      const details = projectAuditLogDetails({
        props: {
          entityType: EAuditEntity.OBJECTIVE,
          actionType: EAuditAction.CREATE,
          entityName: 'My Objective',
          // A legacy id that was later renamed: the name must win.
          snapshot: { name: 'My Objective', tierId: 6, tierName: 'Renamed L1' },
        },
        actor,
      });

      expect(details.snapshot).toMatchObject({ tier: 'Renamed L1' });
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

  // AOP-6760 — org-entity hierarchy change (upgrade / downgrade) logs.
  describe('hierarchy-change (conversion) logs', () => {
    it('projects upgrade_to_division details', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.DEPARTMENT,
        actionType: EAuditAction.UPGRADE_TO_DIVISION,
        entityName: 'Trade Finance',
        snapshot: {
          shortName: 'TF',
          fullName: 'Trade Finance',
          clusterShortName: 'CL1',
          divisionShortName: 'PARENT',
          headOfDepartmentFullName: 'Head HoD',
          personalAssistantFullNames: ['PA One'],
          officeManagerFullNames: ['OM One'],
          departmentAdministratorFullNames: ['Dept Admin'],
          upgradedToDivisionShortName: 'TFDIV',
        },
      };
      const details = projectAuditLogDetails({ props, actor });
      expect(details.snapshot).toEqual({
        shortName: 'TF',
        fullName: 'Trade Finance',
        cluster: 'CL1',
        division: 'PARENT',
        headOfDepartment: 'Head HoD',
        personalAssistant: ['PA One'],
        officeManager: ['OM One'],
        departmentAdministrator: ['Dept Admin'],
        upgradedToDivision: 'TFDIV',
      });
      // Field order matches the Confluence spec.
      expect(Object.keys(details.snapshot as Record<string, unknown>)).toEqual([
        'shortName',
        'fullName',
        'cluster',
        'division',
        'headOfDepartment',
        'personalAssistant',
        'officeManager',
        'departmentAdministrator',
        'upgradedToDivision',
      ]);
      // Former-parent `division` is optional (standalone department has none).
      const standalone = projectAuditLogDetails({
        props: {
          ...props,
          snapshot: { ...props.snapshot, divisionShortName: undefined },
        },
        actor,
      });
      expect(
        (standalone.snapshot as Record<string, unknown>).division,
      ).toBeUndefined();
    });

    it('projects downgrade_to_department details', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.DIVISION,
        actionType: EAuditAction.DOWNGRADE_TO_DEPARTMENT,
        entityName: 'Legacy Division',
        snapshot: {
          shortName: 'LD',
          fullName: 'Legacy Division',
          clusterShortName: 'CL1',
          managingDirectorFullName: 'MD Name',
          personalAssistantFullNames: ['PA One'],
          officeManagerFullNames: ['OM One'],
          divisionAdministratorFullNames: ['Div Admin'],
          downgradedToDepartmentShortName: 'LDEP',
          departmentClusterShortName: 'CL1',
          departmentDivisionShortName: 'HOSTDIV',
        },
      };
      const details = projectAuditLogDetails({ props, actor });
      expect(details.snapshot).toEqual({
        shortName: 'LD',
        fullName: 'Legacy Division',
        cluster: 'CL1',
        managingDirector: 'MD Name',
        personalAssistant: ['PA One'],
        officeManager: ['OM One'],
        divisionAdministrator: ['Div Admin'],
        downgradedToDepartment: 'LDEP',
        departmentCluster: 'CL1',
        departmentDivision: 'HOSTDIV',
      });
      // `departmentDivision` is optional (only when the new department reports to a division).
      const standalone = projectAuditLogDetails({
        props: {
          ...props,
          snapshot: {
            ...props.snapshot,
            departmentDivisionShortName: undefined,
          },
        },
        actor,
      });
      expect(
        (standalone.snapshot as Record<string, unknown>).departmentDivision,
      ).toBeUndefined();
    });

    it('projects downgrade_to_unit details', () => {
      const props: ISeqAuditLogProperties = {
        entityType: EAuditEntity.DEPARTMENT,
        actionType: EAuditAction.DOWNGRADE_TO_UNIT,
        entityName: 'Small Dept',
        snapshot: {
          shortName: 'SD',
          fullName: 'Small Dept',
          clusterShortName: 'CL1',
          divisionShortName: 'PARENT',
          headOfDepartmentFullName: 'Head HoD',
          personalAssistantFullNames: ['PA One'],
          officeManagerFullNames: ['OM One'],
          departmentAdministratorFullNames: ['Dept Admin'],
          downgradedToUnitShortName: 'SDU',
          unitAssociationShortName: 'PARENT',
        },
      };
      const details = projectAuditLogDetails({ props, actor });
      expect(details.snapshot).toEqual({
        shortName: 'SD',
        fullName: 'Small Dept',
        cluster: 'CL1',
        division: 'PARENT',
        headOfDepartment: 'Head HoD',
        personalAssistant: ['PA One'],
        officeManager: ['OM One'],
        departmentAdministrator: ['Dept Admin'],
        downgradedToUnit: 'SDU',
        unitAssociation: 'PARENT',
      });
    });

    it('renders Converted from line only when present', () => {
      // Division create by conversion → "Converted from Department" leads.
      const divConverted = projectAuditLogDetails({
        props: {
          entityType: EAuditEntity.DIVISION,
          actionType: EAuditAction.CREATE,
          snapshot: {
            shortName: 'NDIV',
            fullName: 'New Division',
            convertedFromDepartmentShortName: 'OLDDEP',
          },
        },
        actor,
      });
      const divSnap = divConverted.snapshot as Record<string, unknown>;
      expect(divSnap.convertedFromDepartment).toBe('OLDDEP');
      expect(Object.keys(divSnap)[0]).toBe('convertedFromDepartment');

      // Manual division create → no Converted from line.
      const divManual = projectAuditLogDetails({
        props: {
          entityType: EAuditEntity.DIVISION,
          actionType: EAuditAction.CREATE,
          snapshot: { shortName: 'NDIV', fullName: 'New Division' },
        },
        actor,
      });
      expect(
        (divManual.snapshot as Record<string, unknown>).convertedFromDepartment,
      ).toBeUndefined();

      // Department create by conversion → "Converted from Division".
      const depConverted = projectAuditLogDetails({
        props: {
          entityType: EAuditEntity.DEPARTMENT,
          actionType: EAuditAction.CREATE,
          snapshot: {
            shortName: 'NDEP',
            fullName: 'New Dept',
            convertedFromDivisionShortName: 'OLDDIV',
          },
        },
        actor,
      });
      const depSnap = depConverted.snapshot as Record<string, unknown>;
      expect(depSnap.convertedFromDivision).toBe('OLDDIV');
      expect(Object.keys(depSnap)[0]).toBe('convertedFromDivision');

      // Unit create by conversion → "Converted from Department" (unwired path shape).
      const unitConverted = projectAuditLogDetails({
        props: {
          entityType: EAuditEntity.UNIT,
          actionType: EAuditAction.CREATE,
          snapshot: {
            shortName: 'NU',
            fullName: 'New Unit',
            convertedFromDepartmentShortName: 'OLDDEP',
          },
        },
        actor,
      });
      const unitSnap = unitConverted.snapshot as Record<string, unknown>;
      expect(unitSnap.convertedFromDepartment).toBe('OLDDEP');
      expect(Object.keys(unitSnap)[0]).toBe('convertedFromDepartment');
    });
  });
  // AOP-6912 — CRUD Tiers.
  describe('tier logs', () => {
    const tierProps = (
      actionType: EAuditAction,
      over: Partial<ISeqAuditLogProperties> = {},
    ): ISeqAuditLogProperties => ({
      entityType: EAuditEntity.TIER,
      actionType,
      entityName: 'Regional Tier',
      snapshot: {
        name: 'Regional Tier',
        organizationalLayer: 'function_reporting_to_executive',
      },
      ...over,
    });

    it('exposes "tier" as its own affected area', () => {
      expect(resolveAuditAffectedArea(tierProps(EAuditAction.CREATE))).toBe(
        'tier',
      );
      expect(formatAffectedAreaLabelForExport('tier')).toBe('Tier');
    });

    it.each([
      EAuditAction.CREATE,
      EAuditAction.DELETE,
      EAuditAction.RETIRE,
      EAuditAction.REACTIVATE,
    ])('projects name + humanized org layer for %s', (actionType) => {
      const details = projectAuditLogDetails({
        props: tierProps(actionType),
        actor,
      });
      expect(details.snapshot).toEqual({
        name: 'Regional Tier',
        organizationalLayer: 'Function Reporting To Executive',
      });
      // Name first, layer second — the order the spec lists them in.
      expect(Object.keys(details.snapshot as Record<string, unknown>)).toEqual([
        'name',
        'organizationalLayer',
      ]);
    });

    /**
     * AOP-6914 renamed the emitted field. Audit rows are historic and never
     * rewritten, so rows written before the rename still carry the old plural
     * key holding an *array* of org levels — those must keep rendering.
     */
    it('still projects audit rows written before the AOP-6914 rename', () => {
      const details = projectAuditLogDetails({
        props: tierProps(EAuditAction.CREATE, {
          snapshot: {
            name: 'Legacy Tier',
            organizationalLevels: ['cluster', 'standalone_department'],
          },
        }),
        actor,
      });
      expect(details.snapshot).toEqual({
        name: 'Legacy Tier',
        organizationalLayer: 'Cluster, Standalone Department',
      });
    });

    it('falls back to entityName when the snapshot carries no name', () => {
      const details = projectAuditLogDetails({
        props: tierProps(EAuditAction.RETIRE, {
          snapshot: { organizationalLayer: 'individual_contributor' },
        }),
        actor,
      });
      expect(details.snapshot).toEqual({
        name: 'Regional Tier',
        organizationalLayer: 'Individual Contributor',
      });
    });

    it('projects the update as current name plus a labelled diff', () => {
      const details = projectAuditLogDetails({
        props: tierProps(EAuditAction.UPDATE, {
          entityName: 'Renamed Tier',
          snapshot: { name: 'Renamed Tier' },
          changes: [
            {
              field: 'name',
              oldValue: 'Regional Tier',
              newValue: 'Renamed Tier',
            },
            {
              field: 'organizationalLayer',
              oldValue: 'Executive/Enterprise Level',
              newValue: 'Function Reporting To Executive',
            },
          ],
        }),
        actor,
      });
      expect(details.snapshot).toEqual({ name: 'Renamed Tier' });
      expect(findChange(details, 'Name')).toMatchObject({
        oldValue: 'Regional Tier',
        newValue: 'Renamed Tier',
      });
      expect(findChange(details, 'Organizational Layer')).toMatchObject({
        oldValue: 'Executive/Enterprise Level',
        newValue: 'Function Reporting To Executive',
      });
    });
  });
});
