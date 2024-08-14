export const getUnitByEntityTypeResponse = {
  status: 200,
  description: 'Get units list',
  schema: {
    example: {
      count: 1,
      rows: [
        {
          shortName: 'test',
          fullName: 'test',
          divisionId: 1,
          departmentId: 2,
        },
      ],
    },
  },
};
