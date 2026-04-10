# 🔍 Flagright — User & Transaction Relationship Visualization

A fraud detection prototype that maps relationships between users and transactions using a graph database. Built for the Flagright internship assignment.

---

## 🚀 Quick Start

**Prerequisites:** Docker Desktop

```bash
git clone https://github.com/rahulop17/Flagright--user-transaction.git
cd Flagright--user-transaction
docker-compose up --build
```

| Service | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:4000 |
| Neo4j Browser | http://localhost:7474 |

> Neo4j credentials: `neo4j` / `flagright123`  
> First boot auto-seeds 5,000 users + 100,000 transactions (~40 sec)

---

## 🛠️ Tech Stack

- **Frontend** — React + Vite + Cytoscape.js
- **Backend** — Node.js + Express
- **Database** — Neo4j (Graph DB)
- **DevOps** — Docker + Docker Compose

---

## 📡 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/users` | List users (search, filter, paginate) |
| POST | `/users` | Create / update user |
| GET | `/transactions` | List 100k transactions (sort, filter) |
| POST | `/transactions` | Create transaction |
| GET | `/relationships/user/:id` | All connections of a user |
| GET | `/relationships/transaction/:id` | All connections of a transaction |
| GET | `/relationships/graph/:userId` | Subgraph for visualization |
| GET | `/relationships/shortest-path` | Shortest path between two users |

---

## 🕸️ Graph Schema

### Nodes
| Label | Key Properties |
|-------|---------------|
| `User` | id, name, email, phone, address, paymentMethod, riskScore |
| `Transaction` | id, amount, currency, type, status, ipAddress, deviceId, flagged |

### Relationships
| Edge | Between | Trigger |
|------|---------|---------|
| `SENT_TO` | User → User | Direct money transfer |
| `SENT` | User → Transaction | User sent transaction |
| `RECEIVED_BY` | Transaction → User | User received transaction |
| `SHARED_EMAIL` | User → User | Same email address |
| `SHARED_PHONE` | User → User | Same phone number |
| `SHARED_ADDRESS` | User → User | Same physical address |
| `SHARED_PAYMENT` | User → User | Same payment method |
| `SAME_IP` | Transaction → Transaction | Same IP address |
| `SAME_DEVICE` | Transaction → Transaction | Same device ID |

---

## ✨ Features

- 🔢 100,000 transactions — sort, filter, search, paginate
- 🕸️ Interactive graph with Cytoscape.js
- 🎨 Color-coded edges by relationship type
- 🔗 Auto relationship detection on every insert
- 🔍 Shortest path between any two users
- 🐳 One-command Docker setup
- 🌱 Auto-seed on first boot

---


