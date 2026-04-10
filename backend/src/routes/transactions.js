const router = require("express").Router();
const { runQuery } = require("../services/neo4j");
const { v4: uuidv4 } = require("uuid");

router.get("/", async (req, res) => {
  try {
    const page      = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit     = Math.min(200, parseInt(req.query.limit, 10) || 50);
    const skip      = (page - 1) * limit;
    const type      = req.query.type     || "";
    const status    = req.query.status   || "";
    const currency  = req.query.currency || "";
    const flagged   = req.query.flagged === "true" ? true : req.query.flagged === "false" ? false : null;
    const minAmount = parseFloat(req.query.minAmount) || 0;
    const maxAmount = parseFloat(req.query.maxAmount) || 999999999;
    const search    = req.query.search   || "";
    const sort      = req.query.sort     || "timestamp_desc";

    const sortMap = {
      amount_asc:     "t.amount ASC",
      amount_desc:    "t.amount DESC",
      timestamp_asc:  "t.timestamp ASC",
      timestamp_desc: "t.timestamp DESC",
    };
    const orderBy = sortMap[sort] || "t.timestamp DESC";

    const result = await runQuery(
      `MATCH (t:Transaction)
       WHERE ($type = ""     OR t.type     = $type)
         AND ($status = ""   OR t.status   = $status)
         AND ($currency = "" OR t.currency = $currency)
         AND ($flagged IS NULL OR t.flagged = $flagged)
         AND t.amount >= $minAmount
         AND t.amount <= $maxAmount
         AND ($search = "" OR t.id CONTAINS $search
                          OR toLower(t.description) CONTAINS toLower($search))
       RETURN t
       ORDER BY ${orderBy}
       SKIP toInteger($skip) LIMIT toInteger($limit)`,
      { type, status, currency, flagged, minAmount, maxAmount, search, skip, limit }
    );

    const countResult = await runQuery(
      `MATCH (t:Transaction)
       WHERE ($type = ""     OR t.type     = $type)
         AND ($status = ""   OR t.status   = $status)
         AND ($currency = "" OR t.currency = $currency)
         AND ($flagged IS NULL OR t.flagged = $flagged)
         AND t.amount >= $minAmount
         AND t.amount <= $maxAmount
         AND ($search = "" OR t.id CONTAINS $search
                          OR toLower(t.description) CONTAINS toLower($search))
       RETURN count(t) AS total`,
      { type, status, currency, flagged, minAmount, maxAmount, search }
    );

    const total = countResult.records[0].get("total").toNumber();
    const transactions = result.records.map((r) => r.get("t").properties);

    res.json({ data: transactions, total, page, limit, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const result = await runQuery(
      "MATCH (t:Transaction {id: $id}) RETURN t",
      { id: req.params.id }
    );
    if (!result.records.length) return res.status(404).json({ error: "Transaction not found" });
    res.json(result.records[0].get("t").properties);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/", async (req, res) => {
  try {
    const { senderId, receiverId, amount, currency, type, status, ipAddress, deviceId, description } = req.body;
    if (!senderId || !receiverId || !amount) {
      return res.status(400).json({ error: "senderId, receiverId, and amount are required" });
    }

    const txnId = uuidv4();
    const timestamp = new Date().toISOString();

    await runQuery(
      `MATCH (sender:User {id: $senderId})
       MATCH (receiver:User {id: $receiverId})
       CREATE (t:Transaction {
         id: $id, senderId: $senderId, receiverId: $receiverId,
         amount: $amount, currency: $currency, type: $type,
         status: $status, ipAddress: $ipAddress, deviceId: $deviceId,
         description: $description, timestamp: $timestamp, flagged: false
       })
       MERGE (sender)-[:SENT {timestamp: $timestamp}]->(t)
       MERGE (t)-[:RECEIVED_BY {timestamp: $timestamp}]->(receiver)
       MERGE (sender)-[:SENT_TO {amount: $amount, currency: $currency, timestamp: $timestamp}]->(receiver)`,
      { id: txnId, senderId, receiverId, amount,
        currency: currency||"USD", type: type||"TRANSFER",
        status: status||"COMPLETED", ipAddress: ipAddress||"",
        deviceId: deviceId||"", description: description||"", timestamp }
    );

    res.status(201).json({ id: txnId, message: "Transaction created" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;