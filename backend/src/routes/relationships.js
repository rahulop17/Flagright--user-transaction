const router = require("express").Router();
const { runQuery } = require("../services/neo4j");

router.get("/user/:id", async (req, res) => {
  try {
    const result = await runQuery(
      `MATCH (u:User {id: $id})
       OPTIONAL MATCH (u)-[rel]->(connected)
       RETURN u,
              collect(DISTINCT {
                node: connected,
                relType: type(rel),
                relProps: properties(rel)
              }) AS connections`,
      { id: req.params.id }
    );
    if (!result.records.length) return res.status(404).json({ error: "User not found" });

    const user = result.records[0].get("u").properties;
    const connections = result.records[0].get("connections")
      .filter((c) => c.node !== null)
      .map((c) => ({
        node: c.node.properties,
        nodeLabel: c.node.labels[0],
        relType: c.relType,
        relProps: c.relProps,
      }));

    res.json({ user, connections, count: connections.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/transaction/:id", async (req, res) => {
  try {
    const result = await runQuery(
      `MATCH (t:Transaction {id: $id})
       OPTIONAL MATCH (t)-[rel]-(connected)
       RETURN t,
              collect(DISTINCT {
                node: connected,
                relType: type(rel),
                relProps: properties(rel)
              }) AS connections`,
      { id: req.params.id }
    );
    if (!result.records.length) return res.status(404).json({ error: "Transaction not found" });

    const txn = result.records[0].get("t").properties;
    const connections = result.records[0].get("connections")
      .filter((c) => c.node !== null)
      .map((c) => ({
        node: c.node.properties,
        nodeLabel: c.node.labels?.[0] || "Unknown",
        relType: c.relType,
        relProps: c.relProps,
      }));

    res.json({ transaction: txn, connections, count: connections.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/graph/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const depth = Math.min(parseInt(req.query.depth) || 2, 3);

    const result = await runQuery(
      `MATCH path = (start:User {id: $userId})-[*1..${depth}]-(end)
       UNWIND relationships(path) AS rel
       WITH startNode(rel) AS src, endNode(rel) AS tgt, rel
       RETURN
         collect(DISTINCT { data: { id: elementId(src), label: labels(src)[0], props: properties(src) } }) +
         collect(DISTINCT { data: { id: elementId(tgt), label: labels(tgt)[0], props: properties(tgt) } }) AS nodes,
         collect(DISTINCT { data: { id: elementId(rel), source: elementId(src), target: elementId(tgt), type: type(rel), props: properties(rel) } }) AS edges`,
      { userId }
    );

    if (!result.records.length) return res.json({ nodes: [], edges: [] });

    const nodeMap = new Map();
    result.records[0].get("nodes").forEach((n) => nodeMap.set(n.data.id, n));

    res.json({ nodes: Array.from(nodeMap.values()), edges: result.records[0].get("edges") });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/shortest-path", async (req, res) => {
  try {
    const { from, to } = req.query;
    if (!from || !to) return res.status(400).json({ error: "from and to required" });

    const result = await runQuery(
      `MATCH (a:User {id: $from}), (b:User {id: $to}),
             path = shortestPath((a)-[*]-(b))
       RETURN [node IN nodes(path) | {id: node.id, name: node.name, label: labels(node)[0]}] AS pathNodes,
              length(path) AS hops`,
      { from, to }
    );

    if (!result.records.length) return res.json({ found: false });
    res.json({
      found: true,
      hops: result.records[0].get("hops").toNumber(),
      path: result.records[0].get("pathNodes"),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;