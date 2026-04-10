const router = require("express").Router();
const { runQuery } = require("../services/neo4j");

router.get("/", async (req, res) => {
  try {
    const page    = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit   = Math.min(200, parseInt(req.query.limit, 10) || 50);
    const skip    = (page - 1) * limit;
    const search  = req.query.search  || "";
    const country = req.query.country || "";
    const minRisk = parseFloat(req.query.minRisk) || 0;
    const maxRisk = parseFloat(req.query.maxRisk) || 100;

    const result = await runQuery(
      `MATCH (u:User)
       WHERE ($search = "" OR toLower(u.name) CONTAINS toLower($search)
                          OR toLower(u.email) CONTAINS toLower($search))
         AND ($country = "" OR u.country = $country)
         AND u.riskScore >= $minRisk
         AND u.riskScore <= $maxRisk
       RETURN u
       ORDER BY u.riskScore DESC
       SKIP toInteger($skip) LIMIT toInteger($limit)`,
      { search, country, minRisk, maxRisk, skip, limit }
    );

    const countResult = await runQuery(
      `MATCH (u:User)
       WHERE ($search = "" OR toLower(u.name) CONTAINS toLower($search)
                          OR toLower(u.email) CONTAINS toLower($search))
         AND ($country = "" OR u.country = $country)
         AND u.riskScore >= $minRisk
         AND u.riskScore <= $maxRisk
       RETURN count(u) AS total`,
      { search, country, minRisk, maxRisk }
    );

    const total = countResult.records[0].get("total").toNumber();
    const users = result.records.map((r) => r.get("u").properties);

    res.json({ data: users, total, page, limit, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const result = await runQuery(
      "MATCH (u:User {id: $id}) RETURN u",
      { id: req.params.id }
    );
    if (!result.records.length) return res.status(404).json({ error: "User not found" });
    res.json(result.records[0].get("u").properties);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/", async (req, res) => {
  try {
    const { id, name, email, phone, address, paymentMethod, country, riskScore } = req.body;
    if (!name || !email) return res.status(400).json({ error: "name and email are required" });

    const { v4: uuidv4 } = require("uuid");
    const userId = id || uuidv4();

    await runQuery(
      `MERGE (u:User {id: $id})
       SET u.name          = $name,
           u.email         = $email,
           u.phone         = $phone,
           u.address       = $address,
           u.paymentMethod = $paymentMethod,
           u.country       = $country,
           u.riskScore     = $riskScore,
           u.updatedAt     = $now`,
      { id: userId, name, email, phone: phone||"", address: address||"",
        paymentMethod: paymentMethod||"", country: country||"",
        riskScore: riskScore||0, now: new Date().toISOString() }
    );

    res.status(201).json({ id: userId, message: "User created/updated" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;