require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { ping } = require("./services/neo4j");

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors({ origin: '*' }));
app.use(express.json());

app.use("/users",         require("./routes/users"));
app.use("/transactions",  require("./routes/transactions"));
app.use("/relationships", require("./routes/relationships"));

app.get("/health", async (_req, res) => {
  try {
    await ping();
    res.json({ status: "ok", neo4j: "connected" });
  } catch (err) {
    res.status(503).json({ status: "error", message: err.message });
  }
});

async function autoSeedIfNeeded() {
  if (process.env.AUTO_SEED !== "true") return;
  console.log("🌱 AUTO_SEED=true — checking if DB is already seeded...");

  const { runQuery } = require("./services/neo4j");
  const result = await runQuery("MATCH (u:User) RETURN count(u) AS count LIMIT 1");
  const count = result.records[0].get("count").toNumber();

  if (count > 0) {
    console.log(`✅ DB already has ${count} users — skipping seed`);
    return;
  }

  console.log("🚀 DB is empty — running seed script...");
  const { spawn } = require("child_process");
  const seeder = spawn("node", ["scripts/seedData.js"], {
    stdio: "inherit",
    env: process.env,
  });
  seeder.on("exit", (code) =>
    console.log(code === 0 ? "✅ Seed complete" : `❌ Seed exited with code ${code}`)
  );
}

app.listen(PORT, async () => {
  console.log(`\n🚀 Flagright API running on http://localhost:${PORT}`);

  let retries = 0;
  while (retries < 20) {
    try {
      await ping();
      console.log("✅ Neo4j reachable");
      await autoSeedIfNeeded();
      break;
    } catch {
      retries++;
      console.log(`⏳ Waiting for Neo4j... (${retries}/20)`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
});