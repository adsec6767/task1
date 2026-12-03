# TASKSIO

Multi-level affiliate management and tracking platform. One codebase serves the
owner, admins, employees, publishers and affiliates, with every read and write
scoped to the caller's hierarchy.

## Stack

- Next.js 14 (App Router) + React 18 + TypeScript
- PostgreSQL (tested on Neon) + Drizzle ORM + postgres-js
- JWT in httpOnly cookies (`jose`) + bcrypt password hashing
- Tailwind CSS + lucide-react
- Zod validation on every write endpoint

## Roles and hierarchy

There are exactly five roles, ranked highest to lowest:

| Role | Creates | Typical scope |
| --- | --- | --- |
| `owner` | `admin` | Entire platform |
| `admin` | `employee`, `publisher`, `affiliate` | Own subtree |
| `employee` | `publisher`, `affiliate` | Own subtree |
| `publisher` | `affiliate` | Own subtree |
| `affiliate` | — | Self only |

Every role can generate traffic through short links. Data isolation is enforced
server-side with recursive subtree queries; the UI never decides access.

## Features

- **Dashboard** – real clicks, conversions, approved earnings, pending work and
  14-day series.
- **Accounts** – scoped list, create, edit, archive/suspend, password reset
  (invalidates existing sessions via `sessionVersion`).
- **Offers** – create/edit/approve/pause/archive, payout and cutback history,
  postback credentials.
- **Assignments** – distribute an offer down the tree with per-level payouts,
  downstream caps and click/conversion cutbacks.
- **Short links** – permanent `/go/[code]` links with editable destinations and
  destination history; disabling keeps historical clicks.
- **Tracking** – click logging (unique/duplicate/invalid), signed advertiser
  postbacks, deterministic click scrubbing and conversion review.
- **Earnings** – per-level margin distribution, reversal ledger, CSV reports.
- **Withdrawals** – request, reserve, approve, process, pay or reject with an
  auditable transaction trail.
- **Reports** – daily, offer, account, country and device breakdowns; CSV export.
- **Support** – tickets, threaded replies, internal notes, assignment, status and
  file attachments.
- **Platform** – settings, verified shortener domains, notifications, audit log,
  global search.

## Payout model

Each assignment stores the payout that account keeps for a conversion. An
ancestor earns the difference between its own payout and the downstream payout;
the owner keeps the remaining platform margin.

Example on a $2.50 offer:

| Level | Assignment payout | Earns |
| --- | --- | --- |
| Affiliate | 1.50 | 1.50 |
| Publisher | 1.65 | 0.15 |
| Employee | 1.80 | 0.15 |
| Admin | 2.00 | 0.20 |
| Owner / platform | 2.50 (offer payout) | 0.50 |

Conversion cutbacks (`%` and/or fixed) reduce the effective payout before the
split. Click cutbacks mark a deterministic share of clicks invalid based on the
hashed visitor, so the same visitor is treated consistently.

Balances are derived from records, never from cached counters:

```
available = approved earnings − withdrawals that are not rejected
```

## Tracking flow

1. A user creates a short link for an assigned offer. The destination must share
   a host with the offer's original/tracking URL (open-redirect protection).
2. `GET /go/{code}` validates the link, offer and owner, records the click, then
   redirects with `click_id`, `offer_id`, `user_id` and `sub_id` appended.
3. The advertiser calls the signed postback:

```
GET|POST /api/postback
  offer=OFFER_UUID
  click_id=CLICK_UUID
  tx_id=UNIQUE_TRANSACTION_ID
  status=pending|approved
  ts=UNIX_MILLISECONDS
  signature=HMAC_SHA256_HEX(secret, "ts|offer_id|click_id|tx_id|status")
```

Requests older than five minutes, bad signatures, unknown clicks, invalid clicks
and duplicate `tx_id`/`click_id` pairs are rejected or de-duplicated. Every
attempt is written to `postback_logs`.

## Local setup

Requirements: Node **>= 18.17** (tested on Node 24) and a PostgreSQL database.

```bash
npm install
```

Create `.env.local` (never commit it):

```bash
DATABASE_URL=postgresql://...
JWT_SECRET=<at least 32 characters>
JWT_EXPIRES_HOURS=12
```

Generate a secret with `openssl rand -base64 48`.

Apply migrations:

```bash
npm run db:migrate
```

Create the first owner (only if no owner exists):

```bash
# Temporary env vars for one run
OWNER_BOOTSTRAP_NAME="Platform Owner"
OWNER_BOOTSTRAP_EMAIL="owner@example.com"
OWNER_BOOTSTRAP_PASSWORD="ChangeMe!StrongPassword123"
npm run bootstrap-owner
```

Then remove the `OWNER_BOOTSTRAP_*` variables. The script and
`/api/bootstrap-owner` both refuse to run once an owner exists. Alternatively,
set `OWNER_BOOTSTRAP_TOKEN` and use the setup page (`/setup`).

Run the app:

```bash
npm run dev      # http://localhost:3000
npm run build    # production build
npm start        # serve the production build
```

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_SECRET` | Yes | HS256 signing key, minimum 32 chars |
| `JWT_EXPIRES_HOURS` | No | Session lifetime, default `12` |
| `OWNER_BOOTSTRAP_TOKEN` | First run only | Token gate for `/api/bootstrap-owner` and `/setup` |
| `OWNER_BOOTSTRAP_NAME` | First run only | CLI bootstrap owner name |
| `OWNER_BOOTSTRAP_EMAIL` | First run only | CLI bootstrap owner email |
| `OWNER_BOOTSTRAP_PASSWORD` | First run only | CLI bootstrap owner password (min 10 chars) |

`.env.local`, `.env.*.local` and `uploads/` are gitignored.

## Database

Drizzle schema lives in `src/lib/db/schema.ts`. Migrations are additive SQL files
in `drizzle/`:

- `0000_remarkable_bill_hollister.sql` – original baseline
- `0001_platform_foundation.sql` – platform tables, earnings, transactions,
  domains, settings, support attachments, histories and postback logs

Never regenerate destructive migrations against a live database. Add a new
migration file and apply it with `npm run db:migrate`.

## Security notes

- Every API route revalidates the session against the database and
  `sessionVersion`; password resets and suspensions invalidate live sessions.
- Middleware requires a valid JWT for all non-public routes and rejects
  cross-origin mutating requests.
- `next.config.mjs` sets `X-Frame-Options`, `X-Content-Type-Options`,
  `Referrer-Policy`, `Permissions-Policy` and HSTS.
- Short-link destinations are host-checked against the linked offer.
- Postbacks use HMAC-SHA256, a five-minute timestamp window and idempotent
  transaction IDs.
- Sensitive actions write to `audit_logs`; all financial changes write to the
  `transactions` ledger.
- Support attachments are served through an authenticated route, not a public
  static directory.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Type-check and production build |
| `npm start` | Serve the production build |
| `npm run db:generate` | Generate a Drizzle migration from schema changes |
| `npm run db:migrate` | Apply pending migrations |
| `npm run bootstrap-owner` | Create the first owner (blocked if one exists) |

## Production checklist

- Use a pooled PostgreSQL connection string and keep `ssl` enabled.
- Replace local attachment storage (`uploads/`) with object storage.
- Move the in-memory rate limiter to a shared store (e.g. Redis) for multi-instance
  deployments.
- Add DNS/HTTP domain verification instead of the manual verified/pending flag.
- Add email/WhatsApp delivery if out-of-app notifications are required.
- Back up the database before applying migrations.
