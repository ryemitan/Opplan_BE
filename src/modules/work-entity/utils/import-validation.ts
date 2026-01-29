import {
  EWorkEntityImportColumn,
  EWorkEntityResponsibleKind,
  EWorkEntityTypeId,
} from '@common/enums/work-entity.enum';
import { UploadWorkEntitiesContextDto } from '../dto/upload-work-entities-context.dto';
import { CreateWorkEntityDto } from '../dto/create-work-entity.dto';
import {
  TWorkEntityInsertTask,
  WORK_ENTITY_IMPORT_HEADERS,
} from '@common/types/work-entity.types';
import { BadRequestException } from '@nestjs/common';
import { WORK_ENTITY_ERROR_VOCABULARY } from '@common/error-vocabularies/work-entity.error.vocabulary';
import { UploadWorkEntitiesViaCsvDto } from '../dto/upload-work-entities.dto';
import { RowValidation } from '@common/types/csv.types';

const ALLOWED_HIERARCHY = new Set<string>([
  'I',
  'I+PRG',
  'I+PRJ',
  'I+KA',
  'I+PRG+PRJ+KA',
  'I+PRG+PRJ',
  'I+PRJ+KA',
  'I+PRG+KA',
  'KA',
]);

export function validateWorkEntityRowHierarchy(
  raw: Record<string, string>,
): string | null {
  const sig = getRowSignature(raw);

  if (!sig || !ALLOWED_HIERARCHY.has(sig)) {
    return 'Invalid hierarchy — each row must include at least an Initiative or a standalone Key Activity.';
  }
  return null;
}

export function pickMessage(err: any): string {
  const r = err?.response;
  if (r?.message) {
    if (Array.isArray(r.message)) return r.message.join(' | ');
    return String(r.message);
  }
  return String(err?.message ?? 'Unknown error');
}

function getRowSignature(raw: Record<string, string>): string {
  const i = isNonEmpty(raw[EWorkEntityImportColumn.INITIATIVE]);
  const prg = isNonEmpty(raw[EWorkEntityImportColumn.PROGRAMME]);
  const prj = isNonEmpty(raw[EWorkEntityImportColumn.PROJECT]);
  const ka = isNonEmpty(raw[EWorkEntityImportColumn.KEY_ACTIVITY]);

  const parts: string[] = [];
  if (i) parts.push('I');
  if (prg) parts.push('PRG');
  if (prj) parts.push('PRJ');
  if (ka) parts.push('KA');
  return parts.join('+') || '';
}

function isNonEmpty(v: unknown): boolean {
  return typeof v === 'string'
    ? v.trim().length > 0
    : v != null && String(v).trim().length > 0;
}

export function validateHeader(headers: string[]): string[] {
  const normalized = headers.map((h) => normHeader(h));
  const expected = WORK_ENTITY_IMPORT_HEADERS;

  const ok =
    normalized.length === expected.length &&
    expected.every((h, i) => normalized[i] === h);

  if (!ok) {
    throw new BadRequestException(
      WORK_ENTITY_ERROR_VOCABULARY.INVALID_IMPORT_HEADERS,
    );
  }
  return normalized;
}

function normHeader(h: string): string {
  return String(h ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/^"+|"+$/g, '')
    .trim();
}

export function makeRowKey(raw: Record<string, string>): string {
  return WORK_ENTITY_IMPORT_HEADERS.map((col) =>
    String(raw[col] ?? '').toLowerCase(),
  ).join('|');
}

// Build hierarchical Work Entities from validated rows
export function buildWorkEntitiesInsertTasks(
  validations: RowValidation<UploadWorkEntitiesViaCsvDto>[],
  ctx: UploadWorkEntitiesContextDto,
): TWorkEntityInsertTask[] {
  const tasks = new Map<
    string,
    {
      root: CreateWorkEntityDto;
      rows: Set<RowValidation<UploadWorkEntitiesViaCsvDto>>;
    }
  >();

  const responsibleDivisionId: number | undefined =
    ctx.responsibleKind === EWorkEntityResponsibleKind.DIVISION
      ? ctx.responsibleId
      : undefined;
  const responsibleDepartmentId: number | undefined =
    ctx.responsibleKind === EWorkEntityResponsibleKind.DEPARTMENT
      ? ctx.responsibleId
      : undefined;

  const upsertTask = (key: string, mkRoot: () => CreateWorkEntityDto) => {
    let t = tasks.get(key);
    if (!t) {
      t = { root: mkRoot(), rows: new Set() };
      tasks.set(key, t);
    }
    return t;
  };

  const rootsMap = new Map<string, CreateWorkEntityDto>();

  for (const v of validations) {
    if (v.errors.length) continue;

    const i = String(v.raw[EWorkEntityImportColumn.INITIATIVE] || '').trim();
    const prg = String(v.raw[EWorkEntityImportColumn.PROGRAMME] || '').trim();
    const prj = String(v.raw[EWorkEntityImportColumn.PROJECT] || '').trim();
    const ka = String(v.raw[EWorkEntityImportColumn.KEY_ACTIVITY] || '').trim();

    const sig = [i && 'I', prg && 'PRG', prj && 'PRJ', ka && 'KA']
      .filter(Boolean)
      .join('+');

    const prjWithResponsible = (name: string): CreateWorkEntityDto => ({
      typeId: EWorkEntityTypeId.PROJECT,
      name,
      responsibleDivisionId,
      responsibleDepartmentId,
    });

    const kaWithResponsible = (name: string): CreateWorkEntityDto => ({
      typeId: EWorkEntityTypeId.KEY_ACTIVITY,
      name,
      responsibleDivisionId,
      responsibleDepartmentId,
    });

    const taskKey = (typeId: number, name: string) => `${typeId}|${name}`;

    switch (sig) {
      case 'I': {
        const key = taskKey(EWorkEntityTypeId.INITIATIVE, i);
        const t = upsertTask(key, () =>
          upsertRoot(rootsMap, EWorkEntityTypeId.INITIATIVE, i),
        );
        t.rows.add(v);
        break;
      }
      case 'I+PRG': {
        const key = taskKey(EWorkEntityTypeId.INITIATIVE, i);
        const t = upsertTask(key, () =>
          upsertRoot(rootsMap, EWorkEntityTypeId.INITIATIVE, i),
        );
        const I = t.root;
        upsertChild(I, { typeId: EWorkEntityTypeId.PROGRAMME, name: prg });
        t.rows.add(v);
        break;
      }
      case 'I+PRJ': {
        const key = taskKey(EWorkEntityTypeId.INITIATIVE, i);
        const t = upsertTask(key, () =>
          upsertRoot(rootsMap, EWorkEntityTypeId.INITIATIVE, i),
        );
        const I = t.root;
        upsertChild(I, prjWithResponsible(prj));
        break;
      }
      case 'I+KA': {
        const key = taskKey(EWorkEntityTypeId.INITIATIVE, i);
        const t = upsertTask(key, () =>
          upsertRoot(rootsMap, EWorkEntityTypeId.INITIATIVE, i),
        );
        const I = t.root;
        upsertChild(I, kaWithResponsible(ka));
        t.rows.add(v);
        break;
      }
      case 'I+PRG+PRJ+KA': {
        const key = taskKey(EWorkEntityTypeId.INITIATIVE, i);
        const t = upsertTask(key, () =>
          upsertRoot(rootsMap, EWorkEntityTypeId.INITIATIVE, i),
        );
        const I = t.root;
        const PRG = upsertChild(I, {
          typeId: EWorkEntityTypeId.PROGRAMME,
          name: prg,
        });
        const PRJ = upsertChild(PRG, prjWithResponsible(prj));
        upsertChild(PRJ, kaWithResponsible(ka));
        t.rows.add(v);
        break;
      }
      case 'I+PRG+PRJ': {
        const key = taskKey(EWorkEntityTypeId.INITIATIVE, i);
        const t = upsertTask(key, () =>
          upsertRoot(rootsMap, EWorkEntityTypeId.INITIATIVE, i),
        );
        const I = t.root;
        const PRG = upsertChild(I, {
          typeId: EWorkEntityTypeId.PROGRAMME,
          name: prg,
        });
        upsertChild(PRG, prjWithResponsible(prj));
        t.rows.add(v);
        break;
      }
      case 'I+PRJ+KA': {
        const key = taskKey(EWorkEntityTypeId.INITIATIVE, i);
        const t = upsertTask(key, () =>
          upsertRoot(rootsMap, EWorkEntityTypeId.INITIATIVE, i),
        );
        const I = t.root;
        const PRJ = upsertChild(I, prjWithResponsible(prj));
        upsertChild(PRJ, kaWithResponsible(ka));
        t.rows.add(v);
        break;
      }
      case 'I+PRG+KA': {
        const key = taskKey(EWorkEntityTypeId.INITIATIVE, i);
        const t = upsertTask(key, () =>
          upsertRoot(rootsMap, EWorkEntityTypeId.INITIATIVE, i),
        );
        const I = t.root;
        const PRG = upsertChild(I, {
          typeId: EWorkEntityTypeId.PROGRAMME,
          name: prg,
        });
        upsertChild(PRG, kaWithResponsible(ka));
        t.rows.add(v);
        break;
      }
      case 'KA': {
        const key = taskKey(EWorkEntityTypeId.KEY_ACTIVITY, ka);
        const t = upsertTask(key, () =>
          upsertRoot(rootsMap, EWorkEntityTypeId.KEY_ACTIVITY, ka),
        );
        t.rows.add(v);
        break;
      }
      default: {
        break;
      }
    }
  }
  return Array.from(tasks.values()).map((t) => ({
    root: t.root,
    rows: Array.from(t.rows),
  }));
}

type TChildIdx = Map<string, CreateWorkEntityDto>;
const childrenIndex = new WeakMap<CreateWorkEntityDto, TChildIdx>();

function upsertRoot(
  rootsMap: Map<string, CreateWorkEntityDto>,
  typeId: EWorkEntityTypeId,
  name: string,
) {
  const key = `${typeId}|${name}`;
  let root = rootsMap.get(key);
  if (!root) {
    root = { typeId, name };
    rootsMap.set(key, root);
  }
  return root;
}

function upsertChild(parent: CreateWorkEntityDto, child: CreateWorkEntityDto) {
  parent.children ??= [];
  let idx = childrenIndex.get(parent);
  if (!idx) {
    idx = new Map();
    childrenIndex.set(parent, idx);
  }
  const key = childKey(child);
  const existing = idx.get(key);
  if (existing) return existing;
  parent.children.push(child);
  idx.set(key, child);
  return child;
}

function childKey(c: CreateWorkEntityDto): string {
  const rdiv = c.responsibleDivisionId ?? '';
  const rdep = c.responsibleDepartmentId ?? '';
  return `${c.typeId}|${c.name}|${rdiv}|${rdep}`;
}
