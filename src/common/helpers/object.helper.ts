export const removeEmptyValuesFromObject = (object: object) => {
  const result = {};

  Object.entries(object).forEach(([key, value]) => {
    if (value || value === false) {
      result[key] = value;
    }
  });

  return result;
};
