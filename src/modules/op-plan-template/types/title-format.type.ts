import { ETemplateTitleToken } from '@modules/op-plan-template/enums/template-title-token.enum';

export type TitleSegment =
  | { kind: 'text'; value: string }
  | { kind: 'token'; token: ETemplateTitleToken };

export type TitleFormat = TitleSegment[];
