import { EPdfType } from '@modules/pdf/enums/pdf-type.enum';

export interface IGenerateOpPdf {
  documentId: string;
  type: EPdfType;
  token: string;
  isCopy?: boolean;
}
