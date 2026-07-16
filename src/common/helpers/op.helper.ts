import {
  ISubsectionIncludedStyles,
  ISubsectionSubsectionChildrenStyles,
} from '@common/interfaces/operation-plan.interface';

export const createSubsectionRootStyles = () => ({
  direction: null,
  format: '',
  indent: 0,
  type: 'root',
  version: 1,
});

export const createSubsectionChildrenStyles =
  (): ISubsectionSubsectionChildrenStyles => ({
    children: [],
    direction: null,
    format: '',
    indent: 0,
    type: 'paragraph',
    version: 1,
    textFormat: 0,
    textStyle: '',
  });

export const createIncludedChildrenStyles = (): ISubsectionIncludedStyles => ({
  detail: 0,
  format: 0,
  mode: 'normal',
  style: '',
  type: 'text',
  version: 1,
});

export const createSubsectionObject = (
  children?: ISubsectionIncludedStyles & { text: string },
) => ({
  root: {
    children: [
      {
        ...createSubsectionChildrenStyles(),
        direction: 'ltr',
        children: [
          {
            ...createSubsectionChildrenStyles(),
            direction: 'ltr',
            children: children ? [children] : [],
          },
        ],
      },
    ],
    ...createSubsectionRootStyles(),
    direction: 'ltr',
  },
});

export const createDescriptionObject = (text?: string) => {
  const innerParagraph = {
    ...createSubsectionChildrenStyles(),
    ...(text
      ? { children: [{ ...createIncludedChildrenStyles(), text }] }
      : {}),
  };

  return {
    root: {
      children: [
        {
          ...createSubsectionChildrenStyles(),
          children: [innerParagraph],
        },
      ],
      ...createSubsectionRootStyles(),
    },
  };
};

/**
 * An empty Lexical rich-text value (a single empty paragraph). Used to seed
 * empty table cells when an OP Plan is prefilled or materialized from a
 * template. Lifted verbatim from `OperationPlanService.emptyRichText` so the
 * materialization utils can share it without depending on the service.
 */
export const createEmptyRichText = (): object => ({
  root: {
    children: [
      {
        children: [],
        direction: null,
        format: '',
        indent: 0,
        type: 'paragraph',
        version: 1,
        textFormat: 0,
        textStyle: '',
      },
    ],
    direction: null,
    format: '',
    indent: 0,
    type: 'root',
    version: 1,
  },
});
