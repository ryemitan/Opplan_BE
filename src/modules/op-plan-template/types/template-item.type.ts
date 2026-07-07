import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { TitleFormat } from '@modules/op-plan-template/types/title-format.type';

/**
 * A Subsection Name content element configured on a template section.
 * `label` is the admin-entered subsection name (may be empty while the
 * template is a draft). `predefinedText` reuses the title-format value object
 * (ordered plain-text and/or variable-token segments) and may be empty.
 * `order` is 1-based and contiguous within the owning section's `items[]`.
 */
export type SubsectionItem = {
  uid: string;
  type: ETemplateItemType.SUBSECTION;
  order: number;
  label: string;
  required: boolean;
  predefinedText: TitleFormat;
};

/**
 * Discriminated union of template content elements, keyed by `type`. Today the
 * only member is the Subsection Name element; future element tickets (Budget,
 * Manpower, OP Plan Elements, Key Processes, Work Programmes, free fields)
 * extend this union with their own members.
 */
export type TemplateItem = SubsectionItem;
