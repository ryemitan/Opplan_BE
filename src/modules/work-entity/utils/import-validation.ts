import {
  EWorkEntityImportColumn,
  EWorkEntityTypeId,
} from '@common/enums/work-entity.enum';
import { UploadWorkEntitiesContextDto } from '../dto/upload-work-entities-context.dto';
import { CreateWorkEntityDto } from '../dto/create-work-entity.dto';
import { WORK_ENTITY_IMPORT_HEADERS } from '@common/types/work-entity.types';
import { BadRequestException } from '@nestjs/common';
import { WORK_ENTITY_ERROR_VOCABULARY } from '@common/error-vocabularies/work-entity.error.vocabulary';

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

export function mapRowToTree(
  raw: Record<string, string>,
  ctx: UploadWorkEntitiesContextDto,
): CreateWorkEntityDto {
  const i = raw[EWorkEntityImportColumn.INITIATIVE];
  const prg = raw[EWorkEntityImportColumn.PROGRAMME];
  const prj = raw[EWorkEntityImportColumn.PROJECT];
  const ka = raw[EWorkEntityImportColumn.KEY_ACTIVITY];

  const root: CreateWorkEntityDto = {};
  const sig = getRowSignature(raw);
  const responsibleDivisionId: number | undefined =
    ctx.responsibleKind === 'division' ? ctx.responsibleId : undefined;
  const responsibleDepartmentId: number | undefined =
    ctx.responsibleKind === 'department' ? ctx.responsibleId : undefined;

  switch (sig) {
    case 'I': {
      Object.assign(root, { typeId: EWorkEntityTypeId.INITIATIVE, name: i });
      return root;
    }
    case 'I+PRG': {
      Object.assign(root, {
        typeId: EWorkEntityTypeId.INITIATIVE,
        name: i,
        children: [{ typeId: EWorkEntityTypeId.PROGRAMME, name: prg }],
      });
      return root;
    }
    case 'I+PRJ': {
      Object.assign(root, {
        typeId: EWorkEntityTypeId.INITIATIVE,
        name: i,
        children: [
          {
            typeId: EWorkEntityTypeId.PROJECT,
            name: prj,
            responsibleDivisionId,
            responsibleDepartmentId,
          },
        ],
      });
      return root;
    }
    case 'I+KA': {
      Object.assign(root, {
        typeId: EWorkEntityTypeId.INITIATIVE,
        name: i,
        children: [
          {
            typeId: EWorkEntityTypeId.KEY_ACTIVITY,
            name: ka,
            responsibleDivisionId,
            responsibleDepartmentId,
          },
        ],
      });
      return root;
    }
    case 'I+PRG+PRJ+KA': {
      Object.assign(root, {
        typeId: EWorkEntityTypeId.INITIATIVE,
        name: i,
        children: [
          {
            typeId: EWorkEntityTypeId.PROGRAMME,
            name: prg,
            children: [
              {
                typeId: EWorkEntityTypeId.PROJECT,
                name: prj,
                responsibleDivisionId,
                responsibleDepartmentId,
                children: [
                  {
                    typeId: EWorkEntityTypeId.KEY_ACTIVITY,
                    name: ka,
                    responsibleDivisionId,
                    responsibleDepartmentId,
                  },
                ],
              },
            ],
          },
        ],
      });
      return root;
    }
    case 'I+PRG+PRJ': {
      Object.assign(root, {
        typeId: EWorkEntityTypeId.INITIATIVE,
        name: i,
        children: [
          {
            typeId: EWorkEntityTypeId.PROGRAMME,
            name: prg,
            children: [
              {
                typeId: EWorkEntityTypeId.PROJECT,
                name: prj,
                responsibleDivisionId,
                responsibleDepartmentId,
              },
            ],
          },
        ],
      });
      return root;
    }
    case 'I+PRJ+KA': {
      Object.assign(root, {
        typeId: EWorkEntityTypeId.INITIATIVE,
        name: i,
        children: [
          {
            typeId: EWorkEntityTypeId.PROJECT,
            name: prj,
            responsibleDivisionId,
            responsibleDepartmentId,
            children: [
              {
                typeId: EWorkEntityTypeId.KEY_ACTIVITY,
                name: ka,
                responsibleDivisionId,
                responsibleDepartmentId,
              },
            ],
          },
        ],
      });
      return root;
    }
    case 'I+PRG+KA': {
      Object.assign(root, {
        typeId: EWorkEntityTypeId.INITIATIVE,
        name: i,
        children: [
          {
            typeId: EWorkEntityTypeId.PROGRAMME,
            name: prg,
            children: [
              {
                typeId: EWorkEntityTypeId.KEY_ACTIVITY,
                name: ka,
                responsibleDivisionId,
                responsibleDepartmentId,
              },
            ],
          },
        ],
      });
      return root;
    }
    case 'KA': {
      Object.assign(root, {
        typeId: EWorkEntityTypeId.KEY_ACTIVITY,
        name: ka,
        responsibleDivisionId,
        responsibleDepartmentId,
      });
      return root;
    }
    default:
      throw new Error('Unsupported woek entities hierarchy signature: ' + sig);
  }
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
