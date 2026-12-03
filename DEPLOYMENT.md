# TASKSIO — Deployment Guide

Two supported paths:

- **Vercel + Neon** — fastest, but support attachments need object storage (see §5).
- **VPS (Node + PM2 + Nginx)** — persistent disk works out of the box.

The app already points at a Neon database, so you can reuse that database or
create a separate production branch/project.

---

## 1. Put the code in a Git repository

The project is not a Git repo yet. From `C:\Users\risha\Desktop\gg\tasksio\tasksio`:

```powershell
git init
git add .
git commit -m "TASKSIO platform"
git branch -M main
git remote add origin https://github.com/<you>/tasksio.git
git push -u origin main
```

`.gitignore` already excludes `node_modules/`, `.next/`, `.env`, `.env.local`,
`.env.*.local`, `.env.production`, `*.log`, and `uploads/`. Confirm
`.env.local` is **not** staged before committing:

```powershell
git status --short
```

If you cannot use Git, Vercel's CLI can deploy a folder directly:

```powershell
npm i -g vercel
vercel        # preview
vercel --prod # production
```

---

## 2. Prepare the database (Neon)

1. In the Neon console, copy the **pooled** connection string (host contains
   `-pooler`) and keep `sslmode=require`.
2. Verify the schema is current. Migrations are additive and already applied to
   the existing database; for a brand-new project run them once:

```powershell
$env:DATABASE_URL = "postgresql://...-pooler...neon.tech/neondb?sslmode=require"
npm run db:migrate
```

3. Do **not** regenerate migrations against a live database
   (`db:generate` produces destructive DDL). Add new SQL files to `drizzle/`.

4. Create the first owner if the database has none:

```powershell
$env:OWNER_BOOTSTRAP_NAME = "Platform Owner"
$env:OWNER_BOOTSTRAP_EMAIL = "owner@example.com"
$env:OWNER_BOOTSTRAP_PASSWORD = "ChangeMe!StrongPassword123"
npm run bootstrap-owner
```

The script refuses to run when an owner already exists. Remove the variables
afterwards. Your current database already has an owner, so skip this step when
reusing it.

---

## 3. Configure the shortener domain

Short links are built from the **verified + primary** row in `domains`.
The migrated database currently has `localhost:3000` as primary. After the
first login:

1. Open **Settings → Domains**.
2. Add your real host, e.g. `go.yourdomain.com` with base URL
   `https://go.yourdomain.com`.
3. Set it **verified** and click **Make primary**.
4. Disable the `localhost:3000` row so no links are generated against it.

Existing short links are permanent: the code stays, only the base URL used for
new/copied links changes. Make sure the host actually resolves to the app
(Vercel domain or Nginx server block).

---

## 4. Deploy to Vercel

1. Import the GitHub repo at <https://vercel.com/new>. Framework is detected as
   Next.js; `vercel.json` already sets:
   - build command `npm run build`
   - install command `npm install`
   - region `bom1`
2. Add environment variables for **Production** (and Preview if needed):

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon pooled connection string |
| `JWT_SECRET` | 48+ random bytes, base64 |
| `JWT_EXPIRES_HOURS` | `12` (optional) |

Generate a secret:

```powershell
[Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Maximum 256 }))
```

or `openssl rand -base64 48` where available.

3. Deploy.
4. Add your domains under **Project → Settings → Domains**:
   - `app.yourdomain.com` → the platform UI
   - `go.yourdomain.com` → the shortener (same deployment)

   Create the CNAME records Vercel shows. TLS is automatic.
5. Never commit `.env.local` or add secrets to `vercel.json`.

---

## 5. Support attachments on Vercel (important)

Attachments are written to `uploads/` on the local filesystem. Vercel's
filesystem is read-only apart from `/tmp` and is not shared between instances,
so uploads will fail or disappear there.

Pick one:

- **Recommended:** replace the two filesystem calls with object storage
  (Vercel Blob, S3, Cloudflare R2, Supabase Storage). Changes are limited to:
  - `src/app/api/support/[id]/attachments/route.ts` (upload)
  - `src/app/api/support/attachments/[id]/route.ts` (download)
- Or deploy on a VPS where `uploads/` is a persistent directory (see §6).
- Or temporarily disable attachments; the rest of the platform is unaffected.

---

## 6. Alternative: VPS deployment

Requirements: Node 18.17+, PostgreSQL (or Neon), Nginx, a process manager.

```bash
git clone https://github.com/<you>/tasksio.git
cd tasksio
npm ci
npm run build

# .env.local on the server
# DATABASE_URL=...
# JWT_SECRET=...
# JWT_EXPIRES_HOURS=12

npm run db:migrate     # only when new migrations exist
pm2 start "npm start" --name tasksio
pm2 save
```

Nginx reverse proxy (HTTP → HTTPS via certbot):

```nginx
server {
  server_name app.yourdomain.com go.yourdomain.com;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  client_max_body_size 6m;   # attachments are capped at 5 MB
}
```

Create `uploads/` once and make it writable by the app user:

```bash
mkdir -p uploads/support
```

Back up `uploads/` alongside the database.

---

## 7. Post-deploy checklist

- [ ] `https://app.yourdomain.com/login` loads over HTTPS.
- [ ] Login sets a `Secure`, `SameSite=Strict` cookie (production only).
- [ ] **Settings** — platform name, currency, minimum withdrawal, announcement,
      support contact details.
- [ ] **Domains** — real host verified + primary; `localhost` disabled.
- [ ] Create a test affiliate → short link → open it → confirm a 302 and a click
      row appear.
- [ ] Send a signed postback (see `README.md` for the exact string) and confirm
      it is accepted; replay it and confirm it is rejected.
- [ ] Approve the conversion and check the five-level split.
- [ ] CSV export downloads; audit log records the actions.
- [ ] Optional: upload a support attachment (only if §5 is done).

---

## 8. Operational notes

- **Connection pool:** `src/lib/db/client.ts` uses `max: 1`, which is correct
  for serverless. Any code inside `db.transaction` must use `tx`, never the
  global `db`, or it deadlocks.
- **Rate limiting:** in-memory per instance. Move to Redis/Upstash before
  running multiple instances under real load.
- **Domain verification:** manual flag today; automate DNS/HTTP checks if you
  onboard many domains.
- **Notifications:** in-app only. Add email/WhatsApp/Telegram if required.
- **Backups:** schedule Neon backups/branches, and back up `uploads/` on a VPS.
- **Rollback:** local safety archive is
  `C:\Users\risha\AppData\Local\Temp\opencode\tasksio-backup-20261202-114007.zip`;
  in production use Vercel instant rollback or a previous PM2 release.
- **Health:** watch Vercel function logs for `[api_error]`,
  `[postback_log_fail]`, and `CONNECTION_CLOSED`.
