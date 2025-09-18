import { ISubsectionSubsectionChildrenStyles } from '@common/interfaces/operation-plan.interface';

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

export const createSubsectionObject = (
  children?: ISubsectionSubsectionChildrenStyles & { text: string },
) => ({
  root: {
    children: [
      {
        ...createSubsectionChildrenStyles(),
        children: children ? [children] : [],
      },
    ],
    ...createSubsectionRootStyles(),
  },
});

export const createDescriptionObject = () => {
  return {
    root: {
      children: [
        {
          ...createSubsectionChildrenStyles(),
          children: [
            {
              ...createSubsectionChildrenStyles(),
            },
          ],
        },
      ],
      ...createSubsectionRootStyles(),
    },
  };
};
