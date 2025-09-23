// Usage: MONGO_URI=... EXPECTED_DB=prod_db ALLOW_PROD_WIPE=I_UNDERSTAND mongosh --file truncate-mongo.js
const expect = (name, cond) => {
  if (!cond) {
    throw new Error(`Refusing to run: ${name}`);
  }
};

const env = {
  uri: process.env.MONGO_URI,
  expectedDb: process.env.EXPECTED_DB,
  allow: process.env.ALLOW_PROD_WIPE,
};
expect('MONGO_URI', !!env.uri);
expect('ALLOW_PROD_WIPE', env.allow === 'I_UNDERSTAND');

const targetCollections = [
  'operationplan',
  'operation_plan_copy',
  'operationplanversion',
];

const conn = new Mongo(env.uri);
const dbName = conn.getDBNames ? null : null; // not needed in mongosh
const dbObj = db.getSiblingDB(env.expectedDb || db.getName());
expect('DB name match', dbObj.getName() === (env.expectedDb || db.getName()));

print('Connected to DB:', dbObj.getName());

targetCollections.forEach((c) => {
  const exists = dbObj.getCollectionNames().includes(c);
  if (exists) {
    const before = dbObj[c].countDocuments();
    dbObj[c].deleteMany({});
    const after = dbObj[c].countDocuments();
    print(`Truncated ${c}: ${before} -> ${after}`);
  } else {
    print(`Collection ${c} not found (skipped).`);
  }
});
print('Mongo collections truncated (targeted).');
