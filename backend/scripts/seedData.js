/**
 * seedData.js
 *
 * Generates and inserts into Neo4j:
 *   - 5,000 Users  (with intentionally shared emails/phones/addresses)
 *   - 100,000 Transactions (with shared IPs and device IDs to create links)
 *
 * Relationship detection runs automatically as data is inserted via
 * backend services, but this script also explicitly creates:
 *   - User→User edges  (SHARED_EMAIL, SHARED_PHONE, SHARED_ADDRESS, SHARED_PAYMENT)
 *   - User→Transaction edges (SENT, RECEIVED)
 *   - Txn→Txn edges   (SAME_IP, SAME_DEVICE)
 *
 * Run:  node scripts/seedData.js
 * Or:   docker-compose up  (AUTO_SEED=true triggers this automatically)
 */

const neo4j = require("neo4j-driver");
const { faker } = require("@faker-js/faker");
const { v4: uuidv4 } = require("uuid");

// ── Config ───────────────────────────────────────────────────────────────────
const NEO4J_URI = process.env.NEO4J_URI || "bolt://localhost:7687";
const NEO4J_USER = process.env.NEO4J_USER || "neo4j";
const NEO4J_PASSWORD = process.env.NEO4J_PASSWORD || "flagright123";

const TOTAL_USERS = 5_000;
const TOTAL_TRANSACTIONS = 100_000;
const BATCH_SIZE = 500; // Neo4j batch insert size (tune if memory issues)

// Shared attribute pools — these cause User→User relationships
// A small pool means multiple users WILL share these values (intentional)
const SHARED_EMAILS = Array.from({ length: 200 }, () => faker.internet.email());
const SHARED_PHONES = Array.from({ length: 150 }, () => faker.phone.number());
const SHARED_ADDRESSES = Array.from({ length: 100 }, () => faker.location.streetAddress());
const SHARED_PAYMENTS = Array.from({ length: 80 }, () => faker.finance.creditCardNumber());

// Shared network attributes — cause Transaction→Transaction relationships
const SHARED_IPS = Array.from({ length: 300 }, () => faker.internet.ip());
const SHARED_DEVICES = Array.from({ length: 250 }, () => faker.string.alphanumeric(16));

const TRANSACTION_TYPES = ["CREDIT", "DEBIT", "TRANSFER", "PAYMENT", "REFUND"];
const CURRENCIES = ["USD", "EUR", "GBP", "INR", "AED"];
const STATUS_OPTIONS = ["COMPLETED", "PENDING", "FAILED", "FLAGGED"];

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Pick a random element from an array */
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/** Pick a random element, but 30% of the time use the shared pool (creates links) */
const pickWithBias = (sharedPool, freshFn, sharedChance = 0.3) =>
  Math.random() < sharedChance ? pick(sharedPool) : freshFn();

/** Generate one User object */
function generateUser(index) {
  return {
    id: uuidv4(),
    name: faker.person.fullName(),
    // 30% chance of sharing email with someone else → creates SHARED_EMAIL edge
    email: pickWithBias(SHARED_EMAILS, () => faker.internet.email(), 0.3),
    phone: pickWithBias(SHARED_PHONES, () => faker.phone.number(), 0.25),
    address: pickWithBias(SHARED_ADDRESSES, () => faker.location.streetAddress(), 0.2),
    paymentMethod: pickWithBias(SHARED_PAYMENTS, () => faker.finance.creditCardNumber(), 0.15),
    country: faker.location.countryCode(),
    createdAt: faker.date.past({ years: 3 }).toISOString(),
    riskScore: parseFloat((Math.random() * 100).toFixed(2)),
  };
}

/** Generate one Transaction object */
function generateTransaction(senderUserId, receiverUserId) {
  return {
    id: uuidv4(),
    senderId: senderUserId,
    receiverId: receiverUserId,
    amount: parseFloat((Math.random() * 50_000 + 1).toFixed(2)),
    currency: pick(CURRENCIES),
    type: pick(TRANSACTION_TYPES),
    status: pick(STATUS_OPTIONS),
    // 35% chance of sharing IP with another txn → creates SAME_IP edge
    ipAddress: pickWithBias(SHARED_IPS, () => faker.internet.ip(), 0.35),
    deviceId: pickWithBias(SHARED_DEVICES, () => faker.string.alphanumeric(16), 0.3),
    timestamp: faker.date.past({ years: 2 }).toISOString(),
    description: faker.finance.transactionDescription(),
    flagged: Math.random() < 0.05, // 5% transactions are flagged (fraud simulation)
  };
}

// ── Neo4j Session ─────────────────────────────────────────────────────────────

let driver;

async function getDriver() {
  if (!driver) {
    driver = neo4j.driver(
      NEO4J_URI,
      neo4j.auth.basic(NEO4J_USER, NEO4J_PASSWORD),
      { maxConnectionPoolSize: 50 }
    );
    await driver.verifyConnectivity();
    console.log("✅ Connected to Neo4j");
  }
  return driver;
}

async function runQuery(cypher, params = {}) {
  const d = await getDriver();
  const session = d.session();
  try {
    return await session.run(cypher, params);
  } finally {
    await session.close();
  }
}

// ── Schema / Constraints ──────────────────────────────────────────────────────

async function createConstraints() {
  console.log("📐 Creating constraints and indexes...");
  const queries = [
    // Uniqueness constraints (also create indexes automatically)
    "CREATE CONSTRAINT user_id IF NOT EXISTS FOR (u:User) REQUIRE u.id IS UNIQUE",
    "CREATE CONSTRAINT txn_id  IF NOT EXISTS FOR (t:Transaction) REQUIRE t.id IS UNIQUE",
    // Extra indexes for fast relationship detection queries
    "CREATE INDEX user_email   IF NOT EXISTS FOR (u:User) ON (u.email)",
    "CREATE INDEX user_phone   IF NOT EXISTS FOR (u:User) ON (u.phone)",
    "CREATE INDEX user_address IF NOT EXISTS FOR (u:User) ON (u.address)",
    "CREATE INDEX user_payment IF NOT EXISTS FOR (u:User) ON (u.paymentMethod)",
    "CREATE INDEX txn_ip       IF NOT EXISTS FOR (t:Transaction) ON (t.ipAddress)",
    "CREATE INDEX txn_device   IF NOT EXISTS FOR (t:Transaction) ON (t.deviceId)",
    "CREATE INDEX txn_sender   IF NOT EXISTS FOR (t:Transaction) ON (t.senderId)",
    "CREATE INDEX txn_status   IF NOT EXISTS FOR (t:Transaction) ON (t.status)",
    "CREATE INDEX txn_flagged  IF NOT EXISTS FOR (t:Transaction) ON (t.flagged)",
  ];
  for (const q of queries) {
    await runQuery(q);
  }
  console.log("✅ Constraints and indexes ready");
}

// ── Step 1: Seed Users ────────────────────────────────────────────────────────

async function seedUsers() {
  console.log(`\n👤 Seeding ${TOTAL_USERS} users in batches of ${BATCH_SIZE}...`);

  const allUsers = Array.from({ length: TOTAL_USERS }, (_, i) => generateUser(i));

  for (let i = 0; i < allUsers.length; i += BATCH_SIZE) {
    const batch = allUsers.slice(i, i + BATCH_SIZE);

    // MERGE so re-running the script doesn't create duplicates
    await runQuery(
      `UNWIND $users AS u
       MERGE (node:User {id: u.id})
       SET node.name         = u.name,
           node.email        = u.email,
           node.phone        = u.phone,
           node.address      = u.address,
           node.paymentMethod= u.paymentMethod,
           node.country      = u.country,
           node.createdAt    = u.createdAt,
           node.riskScore    = u.riskScore`,
      { users: batch }
    );

    process.stdout.write(`\r  Progress: ${Math.min(i + BATCH_SIZE, TOTAL_USERS)}/${TOTAL_USERS}`);
  }
  console.log("\n✅ Users seeded");
  return allUsers;
}

// ── Step 2: Seed Transactions + User→Txn edges ───────────────────────────────

async function seedTransactions(users) {
  console.log(`\n💸 Seeding ${TOTAL_TRANSACTIONS} transactions in batches of ${BATCH_SIZE}...`);

  const userIds = users.map((u) => u.id);

  for (let i = 0; i < TOTAL_TRANSACTIONS; i += BATCH_SIZE) {
    const batch = [];
    for (let j = 0; j < BATCH_SIZE && i + j < TOTAL_TRANSACTIONS; j++) {
      // Random sender and receiver (different users)
      let senderIdx = Math.floor(Math.random() * userIds.length);
      let receiverIdx = Math.floor(Math.random() * userIds.length);
      while (receiverIdx === senderIdx) {
        receiverIdx = Math.floor(Math.random() * userIds.length);
      }
      batch.push(generateTransaction(userIds[senderIdx], userIds[receiverIdx]));
    }

    // Create Transaction nodes + SENT_TO and PARTICIPATED_IN edges in one query
    await runQuery(
      `UNWIND $txns AS t
       MERGE (txn:Transaction {id: t.id})
       SET txn.amount      = t.amount,
           txn.currency    = t.currency,
           txn.type        = t.type,
           txn.status      = t.status,
           txn.ipAddress   = t.ipAddress,
           txn.deviceId    = t.deviceId,
           txn.timestamp   = t.timestamp,
           txn.description = t.description,
           txn.flagged     = t.flagged,
           txn.senderId    = t.senderId,
           txn.receiverId  = t.receiverId

       WITH txn, t
       MATCH (sender:User   {id: t.senderId})
       MATCH (receiver:User {id: t.receiverId})

       MERGE (sender)-[:SENT {timestamp: t.timestamp}]->(txn)
       MERGE (txn)-[:RECEIVED_BY {timestamp: t.timestamp}]->(receiver)
       MERGE (sender)-[:SENT_TO {
           amount:    t.amount,
           currency:  t.currency,
           timestamp: t.timestamp
       }]->(receiver)`,
      { txns: batch }
    );

    process.stdout.write(
      `\r  Progress: ${Math.min(i + BATCH_SIZE, TOTAL_TRANSACTIONS)}/${TOTAL_TRANSACTIONS}`
    );
  }
  console.log("\n✅ Transactions seeded");
}

// ── Step 3: Detect & create Shared Attribute edges (User→User) ───────────────

async function createSharedAttributeEdges() {
  console.log("\n🔗 Creating shared attribute edges between users...");

  // SHARED_EMAIL: users who share the same email → suspicious duplicate accounts
  await runQuery(`
    MATCH (a:User), (b:User)
    WHERE a.id < b.id AND a.email = b.email
    MERGE (a)-[:SHARED_EMAIL {email: a.email}]->(b)
  `);
  console.log("  ✓ SHARED_EMAIL edges created");

  // SHARED_PHONE
  await runQuery(`
    MATCH (a:User), (b:User)
    WHERE a.id < b.id AND a.phone = b.phone
    MERGE (a)-[:SHARED_PHONE {phone: a.phone}]->(b)
  `);
  console.log("  ✓ SHARED_PHONE edges created");

  // SHARED_ADDRESS
  await runQuery(`
    MATCH (a:User), (b:User)
    WHERE a.id < b.id AND a.address = b.address
    MERGE (a)-[:SHARED_ADDRESS {address: a.address}]->(b)
  `);
  console.log("  ✓ SHARED_ADDRESS edges created");

  // SHARED_PAYMENT_METHOD
  await runQuery(`
    MATCH (a:User), (b:User)
    WHERE a.id < b.id AND a.paymentMethod = b.paymentMethod
    MERGE (a)-[:SHARED_PAYMENT {paymentMethod: a.paymentMethod}]->(b)
  `);
  console.log("  ✓ SHARED_PAYMENT edges created");
}

// ── Step 4: Detect & create Txn→Txn edges ────────────────────────────────────

async function createTransactionLinks() {
  console.log("\n🔗 Creating transaction-to-transaction edges...");

  // SAME_IP: transactions from the same IP address → possible coordinated fraud
  // We limit to 10 per IP to avoid creating millions of edges on shared IPs
  await runQuery(`
    MATCH (a:Transaction), (b:Transaction)
    WHERE a.id < b.id
      AND a.ipAddress = b.ipAddress
      AND a.ipAddress IS NOT NULL
    WITH a, b LIMIT 200000
    MERGE (a)-[:SAME_IP {ip: a.ipAddress}]->(b)
  `);
  console.log("  ✓ SAME_IP edges created");

  // SAME_DEVICE
  await runQuery(`
    MATCH (a:Transaction), (b:Transaction)
    WHERE a.id < b.id
      AND a.deviceId = b.deviceId
      AND a.deviceId IS NOT NULL
    WITH a, b LIMIT 200000
    MERGE (a)-[:SAME_DEVICE {deviceId: a.deviceId}]->(b)
  `);
  console.log("  ✓ SAME_DEVICE edges created");
}

// ── Step 5: Print summary stats ───────────────────────────────────────────────

async function printStats() {
  console.log("\n📊 Database summary:");

  const result = await runQuery(`
    MATCH (u:User)        WITH count(u) AS users
    MATCH (t:Transaction) WITH users, count(t) AS txns
    RETURN users, txns
  `);

  const { users, txns } = result.records[0].toObject();
  console.log(`  Users:        ${users}`);
  console.log(`  Transactions: ${txns}`);

  const relResult = await runQuery(`
    MATCH ()-[r]->()
    RETURN type(r) AS relType, count(r) AS count
    ORDER BY count DESC
  `);

  console.log("\n  Relationship counts:");
  relResult.records.forEach((rec) => {
    const { relType, count } = rec.toObject();
    console.log(`    ${relType.padEnd(20)} ${count}`);
  });
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  console.log("🚀 Starting Flagright seed script");
  console.log(`   Target: ${TOTAL_USERS} users, ${TOTAL_TRANSACTIONS} transactions\n`);

  const startTime = Date.now();

  try {
    await createConstraints();
    const users = await seedUsers();
    await seedTransactions(users);
    await createSharedAttributeEdges();
    await createTransactionLinks();
    await printStats();

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`\n✅ Seeding complete in ${elapsed}s`);
  } catch (err) {
    console.error("❌ Seed failed:", err);
    process.exit(1);
  } finally {
    if (driver) await driver.close();
  }
}

main();