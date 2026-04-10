const neo4j = require("neo4j-driver");

const URI = process.env.NEO4J_URI || "bolt://localhost:7687";
const USER = process.env.NEO4J_USER || "neo4j";
const PASSWORD = process.env.NEO4J_PASSWORD || "flagright123";

const driver = neo4j.driver(
  URI,
  neo4j.auth.basic(USER, PASSWORD),
  { maxConnectionPoolSize: 50, connectionAcquisitionTimeout: 5000 }
);

async function runQuery(cypher, params = {}) {
  const session = driver.session();
  try {
    return await session.run(cypher, params);
  } finally {
    await session.close();
  }
}

async function ping() {
  await driver.verifyConnectivity();
}

module.exports = { driver, runQuery, ping };