# PROJECT STATUS

Last updated: 2026-12-02

## Overall status

The TASKSIO multi-level affiliate platform is implemented end-to-end and passes a
clean type-check, production build and a 69-assertion runtime smoke test against
the live database. Existing owner/offer data was preserved, and all test records
created during verification were removed afterwards.

## Implemented

### Core

- Five roles (`owner`, `admin`, `employee`, `publisher`, `affiliate`) with a
  server-enforced creation matrix and rank checks.
- Recursive hierarchy scoping for reads and writes; affiliates see only
  themselves, every other role sees its own subtree.
- JWT httpOnly sessions with database + `sessionVersion` revalidation on every
  request. Password resets and suspensions invalidate existing sessions.
- CSRF origin checks for mutating API calls, security headers, and route-level
  dynamic rendering for all 32 API routes.

### Business modules

- **Accounts** – scoped list/search/filter, create, edit, suspend, archive,
  admin password reset.
- **Offers** – create, edit, approve/reject/pause/archive, payout and cutback
  history, postback secret and copy-ready setup panel.
- **Assignments** – hierarchy-aware payout distribution with per-level caps,
  maximum downstream payout and click/conversion cutbacks; updates are audited.
- **Short links** – permanent `/go/[code]` links, editable destinations with
  history, disable without deleting history, destination-host allowlisting.
- **Tracking** – click persistence (unique/duplicate/invalid), device/geo/source
  capture, deterministic click scrubbing, public redirect with tracking params.
- **Postbacks** – HMAC-SHA256 signature, five-minute timestamp window, replay and
  duplicate protection, pending/approved flows, full postback log.
- **Earnings** – per-level margin split, approval/rejection/reversal, idempotent
  `transactions` ledger entries.
- **Withdrawals** – request with balance reservation, approve, process, pay or
  reject, reviewer scope checks, payment records.
- **Reports** – daily/offer/account/country/device aggregation, date filters and
  CSV export.
- **Support** – tickets, threaded messages, internal notes hidden from requesters,
  assignment, status/priority changes, authenticated attachment upload/download.
- **Platform** – settings, support contact settings, verified shortener domains,
  notifications, audit log viewer and global search.

### Financial model

The $2.50 example is implemented and verified: affiliate $1.50, publisher $0.15,
employee $0.15, admin $0.20, owner/platform $0.50. Conversion cutbacks reduce
the effective payout before splitting; click cutbacks scrub a deterministic
percentage of clicks. Balances are computed as approved earnings minus
non-rejected withdrawals.

## Database

- Schema: `src/lib/db/schema.ts`
- Migrations: `drizzle/0000_remarkable_bill_hollister.sql`,
  `drizzle/0001_platform_foundation.sql`
- `0001_platform_foundation` was written as an additive migration and applied to
  the live database. Existing tables/rows were not dropped.
- The live database retains its original owner and offer. The default shortener
  domain (`localhost:3000`) is verified and primary.
- A safety backup was taken before the work:
  `C:\Users\risha\AppData\Local\Temp\opencode\tasksio-backup-20261202-114007.zip`.

## Verification

### Static

- `npx tsc --noEmit` – clean, no errors.
- `npm run build` – succeeds; full App Router route map compiled (19 static
  pages, all API routes dynamic) with no `Dynamic server usage` warnings. The
  build was re-run after the two deadlock fixes and still passes.

### Runtime smoke test

A temporary script started the app, minted signed sessions for each role, and ran
69 assertions against the running server and database. All passed:

- Auth: owner `/api/auth/me`, unauthenticated rejection.
- Hierarchy: create admin → employee → publisher → affiliate; employee cannot
  create admin; affiliate account list contains only itself.
- Offers: owner creates offer; four payout levels assigned; assignment caps
  enforced.
- Tracking: short link creation, 302 redirect, `click_id` propagation, click row
  and link counter.
- Postbacks: signed pending postback accepted; expired/bad postback rejected;
  approved postback auto-approves.
- Earnings: exact split 1.50 / 0.15 / 0.15 / 0.20 / 0.50; five credit ledger
  entries; reversal writes five debit entries and restores the balance.
- Withdrawals: request reserves balance; publisher cannot review; admin approves
  and marks paid; paid amount reflected in finance summary.
- Support: affiliate ticket; owner internal note hidden from affiliate; public
  reply visible; owner closes ticket.
- Notifications, CSV report export, audit access and audit denial.
- 15 authenticated pages rendered successfully (dashboard, accounts, offers,
  offer detail, shortener, conversions, withdrawals, reports, support, ticket,
  audit, settings, notifications, search, profile) plus the affiliate dashboard.

### Bugs found and fixed during verification

1. `distributeConversion` queried `loadAccountChain` through the global pool
   while a transaction held the single pooled connection. This caused a
   multi-minute stall. The chain query now runs on the transaction executor.
2. Withdrawal review resolved `subtreeIds` inside its transaction, causing the
   same self-deadlock. Scope is now resolved before the transaction opens.

All verification records were cleaned up and `platform_settings.min_withdrawal`
was restored to its previous value.

## Known production gaps

- Support attachments are stored in local `uploads/`; use object storage in a
  serverless/multi-instance deployment.
- The rate limiter is in-memory per instance; move it to Redis (or equivalent)
  for horizontal scaling.
- Shortener domain verification is a manual verified/pending flag; DNS/HTTP
  ownership checks are not automated.
- Notifications are in-app only; email/WhatsApp/Telegram delivery is not wired.
- No automated test suite is committed yet; the runtime checks above were run as
  a temporary script and are documented here rather than shipped.
- Withdrawal review is limited to owner/admin by the capability matrix.

## Suggested next steps

1. Add a committed unit/integration test suite for earnings, postback validation
   and hierarchy authorization.
2. Add object storage for attachments and a shared rate-limit store.
3. Automate domain ownership verification.
4. Add out-of-app notification delivery if required.
5. Set up scheduled reconciliation for stale pending withdrawals.
