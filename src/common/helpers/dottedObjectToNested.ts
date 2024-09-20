export const dottedObjectToNested = (input: object[]) => {
  return input.map((elem) => {
    const result = {};

    for (const key in elem) {
      const value = elem[key];
      const keys = key.split('.');

      keys.reduce((acc, cur, index) => {
        if (index === keys.length - 1) {
          acc[cur] = value;
        } else {
          if (!acc[cur]) {
            acc[cur] = {};
          }
        }
        return acc[cur];
      }, result);
    }

    return result;
  });
};
