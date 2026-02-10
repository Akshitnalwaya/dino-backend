# Internal Wallet Service

A high-performance, transactional wallet service for managing application-specific virtual credits (e.g., Gold Coins, Diamonds, Loyalty Points) in a gaming/rewards platform. Built with a **double-entry ledger** architecture for full auditability and data integrity.

---

## Tech Stack

| Layer        | Technology             | Why                                                                                       |
| ------------ | ---------------------- | ----------------------------------------------------------------------------------------- |
| **Runtime**  | Node.js + TypeScript   | Type safety catches bugs at compile time; async I/O handles high concurrency efficiently.  |
| **Framework**| Express.js             | Minimal, battle-tested HTTP framework with rich middleware ecosystem.                      |
| **Database** | PostgreSQL             | Best-in-class ACID transactions, row-level locking (`SELECT ... FOR UPDATE`), and advisory locks for deadlock avoidance. |
| **ORM**      | Knex.js                | Lightweight query builder — gives full control over SQL while handling migrations/seeds.   |
| **Validation** | Zod                  | Runtime schema validation for request payloads with TypeScript type inference.             |
| **Container**| Docker + Docker Compose | One-command setup: spins up app + Postgres + runs seeds automatically.                   |

---

## Architecture

### Double-Entry Ledger

Instead of simply updating a `balance` column, every transaction creates **two ledger entries** (a debit and a credit), ensuring the books always balance. The wallet balance is derived from the sum of ledger entries.

```
Wallet Top-up:   Treasury --(-100)--> User Wallet  (Treasury debited, User credited)
Bonus:           Treasury --(-50)-->  User Wallet  (Treasury debited, User credited)
Purchase/Spend:  User Wallet --(-30)--> Revenue    (User debited, Revenue credited)
```

### Concurrency Strategy

1. **Row-Level Locking**: `SELECT ... FOR UPDATE` on wallet rows within a transaction to prevent race conditions on balance reads/writes.
2. **Ordered Locking**: When a transaction involves multiple wallets, locks are always acquired in ascending wallet ID order to **prevent deadlocks**.
3. **Idempotency Keys**: Every transaction accepts a unique `idempotency_key`. Duplicate requests return the original result instead of executing again. Enforced via a unique DB constraint.
4. **Optimistic Balance Check**: After acquiring the lock, balance is re-verified before committing to prevent negative balances.

---

## Project Structure

```
backend/
├── src/
│   ├── config/             # App & DB configuration
│   │   └── index.ts
│   ├── controllers/        # Request handlers (thin layer)
│   │   ├── wallet.controller.ts
│   │   └── transaction.controller.ts
│   ├── db/
│   │   ├── migrations/     # Knex migration files
│   │   │   └── 001_initial_schema.ts
│   │   └── seeds/          # Knex seed files
│   │       └── 001_seed_data.ts
│   ├── middleware/          # Express middleware
│   │   ├── errorHandler.ts
│   │   └── validateRequest.ts
│   ├── models/             # Database models / queries
│   │   ├── wallet.model.ts
│   │   ├── ledger.model.ts
│   │   └── asset.model.ts
│   ├── routes/             # Route definitions
│   │   └── index.ts
│   ├── services/           # Core business logic
│   │   ├── wallet.service.ts
│   │   └── transaction.service.ts
│   ├── types/              # TypeScript type definitions
│   │   └── index.ts
│   ├── utils/              # Helpers (idempotency, etc.)
│   │   └── idempotency.ts
│   └── app.ts              # Express app entry point
├── tests/
│   ├── unit/               # Unit tests
│   └── integration/        # Integration / concurrency tests
├── scripts/
│   └── seed.sql            # Raw SQL seed (alternative to Knex seeds)
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── knexfile.ts
├── tsconfig.json
├── package.json
└── README.md
```

---

## Getting Started

### Prerequisites

- **Docker & Docker Compose** (recommended) — OR —
- **Node.js >= 18** and **PostgreSQL >= 14** installed locally

### Option 1: Docker (Recommended)

```bash
# Clone and navigate to the project
cd backend

# Start everything (app + Postgres + auto-seed)
docker-compose up --build

# The API will be available at http://localhost:3000
```

### Option 2: Local Setup

```bash
# 1. Install dependencies
cd backend
npm install

# 2. Set up environment variables
cp .env.example .env
# Edit .env with your Postgres credentials

# 3. Run database migrations
npm run migrate

# 4. Seed the database
npm run seed

# 5. Start the development server
npm run dev

# The API will be available at http://localhost:3000
```

---

## API Endpoints

### Wallets

| Method | Endpoint                         | Description                          |
| ------ | -------------------------------- | ------------------------------------ |
| GET    | `/api/v1/wallets/:userId`        | Get all wallets for a user           |
| GET    | `/api/v1/wallets/:userId/:assetSymbol` | Get wallet balance for a specific asset |

### Transactions

| Method | Endpoint                         | Description                          |
| ------ | -------------------------------- | ------------------------------------ |
| POST   | `/api/v1/transactions/topup`     | Top-up wallet (purchase credits)     |
| POST   | `/api/v1/transactions/bonus`     | Issue bonus/incentive credits        |
| POST   | `/api/v1/transactions/spend`     | Spend credits on a service           |
| GET    | `/api/v1/transactions/:walletId` | Get transaction history for a wallet |

### Request Examples

**Top-up (Purchase Credits)**
```json
POST /api/v1/transactions/topup
{
  "userId": "user_1",
  "assetType": "gold_coins",
  "amount": 100,
  "idempotencyKey": "txn_abc123",
  "description": "Purchased 100 Gold Coins"
}
```

**Issue Bonus**
```json
POST /api/v1/transactions/bonus
{
  "userId": "user_1",
  "assetType": "gold_coins",
  "amount": 50,
  "idempotencyKey": "bonus_xyz789",
  "description": "Referral bonus"
}
```

**Spend Credits**
```json
POST /api/v1/transactions/spend
{
  "userId": "user_1",
  "assetType": "gold_coins",
  "amount": 30,
  "idempotencyKey": "spend_def456",
  "description": "Bought Legendary Sword"
}
```

### Response Format

**Success:**
```json
{
  "success": true,
  "data": {
    "transactionId": "txn_uuid",
    "walletId": "wallet_uuid",
    "newBalance": 120,
    "type": "topup",
    "amount": 100,
    "createdAt": "2026-02-09T12:00:00Z"
  }
}
```

**Error:**
```json
{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_BALANCE",
    "message": "Wallet balance is 70, cannot spend 100"
  }
}
```

---

## Database Schema

### Tables

- **`asset_types`** — Defines virtual currencies (Gold Coins, Diamonds, etc.)
- **`users`** — User accounts
- **`wallets`** — One wallet per user per asset type; stores cached `balance`
- **`ledger_entries`** — Double-entry records (every transaction = 2 entries)
- **`transactions`** — Transaction metadata with idempotency key (unique constraint)

### ER Diagram (Simplified)

```
users (1) ──── (*) wallets (*) ──── (1) asset_types
                     │
                     │ (1)
                     │
                (*) ledger_entries (*) ──── (1) transactions
```

---

## Seed Data

The seed script initializes:

| Entity          | Data                                                       |
| --------------- | ---------------------------------------------------------- |
| **Asset Types** | Gold Coins, Diamonds, Loyalty Points                       |
| **System Accounts** | Treasury (source for top-ups/bonuses), Revenue (destination for spends) |
| **Users**       | `user_1` (Alice) with 1000 Gold Coins, `user_2` (Bob) with 500 Gold Coins |

---

## Scripts

| Command              | Description                          |
| -------------------- | ------------------------------------ |
| `npm run dev`        | Start dev server with hot-reload     |
| `npm run build`      | Compile TypeScript to JavaScript     |
| `npm start`          | Run compiled production build        |
| `npm run migrate`    | Run database migrations              |
| `npm run migrate:rollback` | Rollback last migration        |
| `npm run seed`       | Seed the database                    |
| `npm test`           | Run test suite                       |

---

## Environment Variables

```env
NODE_ENV=development
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=wallet_service
DB_USER=postgres
DB_PASSWORD=postgres
```

---

## Concurrency & Idempotency Deep Dive

### Race Condition Prevention

```
Thread A: BEGIN → SELECT wallet FOR UPDATE → read balance=100 → update to 50 → COMMIT
Thread B: BEGIN → SELECT wallet FOR UPDATE → ⏳ waits... → reads balance=50 → update to 0 → COMMIT
```

The `FOR UPDATE` lock ensures Thread B waits for Thread A to finish, preventing both threads from reading the same stale balance.

### Deadlock Avoidance

When a transaction touches multiple wallets (e.g., internal transfer scenario), locks are **always acquired in ascending wallet ID order**:

```typescript
const sortedIds = [walletA.id, walletB.id].sort();
await trx('wallets').whereIn('id', sortedIds).orderBy('id').forUpdate();
```

This consistent ordering eliminates circular wait conditions.

### Idempotency

Each transaction request must include an `idempotencyKey`. Before executing:
1. Check if a transaction with this key already exists.
2. If yes, return the cached result.
3. If no, proceed and store the key with the result.

This is enforced by a **unique constraint** on the `idempotency_key` column, making it safe even under concurrent duplicate requests.
# dino-backend
