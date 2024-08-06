export const removeEmptyValuesFromObject = (object: object) => {
  const result = {};

  Object.entries(object).forEach(([key, value]) => {
    if (value || value === false) {
      result[key] = value;
    }
  });

  return result;
};

export const removeDuplicatesFromObjectArrays = (obj: object): object => {
  const result = {};

  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      result[key] = {};
      for (const innerKey in obj[key]) {
        if (obj[key].hasOwnProperty(innerKey)) {
          result[key][innerKey] = [...new Set(obj[key][innerKey])];
        }
      }
    }
  }

  return result;
};
