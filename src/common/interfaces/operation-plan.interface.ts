import { IDivisionWithoutJoins } from '@common/interfaces/division.interface';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { IDepartmentBaseResponseWithoutJoins } from '@common/interfaces/department.interface';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { Types } from 'mongoose';
import { ISubsidiaryWithoutJoins } from './subsidiary.interface';

export interface IApprovalDates {
  initial: Date;
  mostRecent: Date;
}

export interface IOPPlanUser {
  id: number;
  firstName: string;
  lastName: string;
}

export interface IOperationPlanBaseResponse {
  id: string;
  entityType: EOperationPlanEntityType;
  entityId: number;
  year: number;
  subsection: string;
  status: EOperationPlanStatus;
  opPlanHTML: string;
  division?: IDivisionWithoutJoins;
  department?: IDepartmentBaseResponseWithoutJoins;
  subsidiary?: ISubsidiaryWithoutJoins;
  createdAt: Date;
  updatedAt: Date;
  changedByUser: IOPPlanUser;
  createdByUser: IOPPlanUser;
  approvedByUser: IOPPlanUser;
  duplicatedActivitiesCount: number;
  copies?: {
    _id: string;
  }[];
  approvalDates?: IApprovalDates;
  /**
   * AOP-6910 AC 10.a.iii.1 — true when the owning Department/Division has been
   * archived by a conversion. Render-time signal for the disabled Reopen /
   * Recall actions; the server enforces it with 400/283 regardless.
   */
  belongsToArchivedEntity?: boolean;
}

export interface ISubsectionIncludedStyles {
  mode: string;
  format: number;
  style: string;
  detail: number;
  type: string;
  version: number;
}

export interface ISubsectionSubsectionChildrenStyles {
  children: (
    | ISubsectionSubsectionChildrenStyles
    | (ISubsectionIncludedStyles & { text: string })
  )[];
  direction: string | null;
  format: string;
  indent: number;
  type: string;
  version: number;
  textFormat: number;
  textStyle: string;
}

export interface IOPEntityIds {
  divisionIds: number[];
  departmentIds: number[];
  subsidiaryIds: number[];
}

export interface DiffResult {
  path: string;
  valueInMain: object;
  valueInCopy: object;
}

export interface IRemoveOPCopyResponse {
  _id: Types.ObjectId;
  mainOpPlanId: Types.ObjectId;
}

export interface IRichTextBaseItem {
  type: string;
  version: number;
}

export interface IRichTextTextItem extends IRichTextBaseItem {
  type: 'text';
  text: string;
  detail: number;
  format: number;
  mode: 'normal' | string;
  style: string;
}

export interface RichTextElementItem extends IRichTextBaseItem {
  children?: TRichTextItem[];
  direction?: 'ltr' | 'rtl' | '';
  format?: string;
  indent?: number;
  textFormat?: number;
  textStyle?: string;
}

export type TRichTextItem = IRichTextTextItem | RichTextElementItem;

export interface IRichTextValue {
  root: RichTextElementItem & {
    type: 'root';
    children?: TRichTextItem[];
  };
}

export interface ItemWithValue {
  value: string | IRichTextValue | null | undefined;
}
