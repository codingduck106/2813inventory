# Team Inventory System

Parts & tools inventory tracker built for a FIRST Robotics-style team, but
usable by anyone. Next.js (App Router) + PostgreSQL + Prisma, deployable to
Vercel with a real Postgres database (Neon, Supabase, or Vercel's own
Postgres storage all work).

## What it does

- **Unique IDs**: every item gets `[SUBTEAM]-[PART/TOOL]-[NUMBER]` automatically
  (e.g. `MECH-PART-001`) via an atomic counter — safe even if two people add
  items at the same instant.
- **Two tracking types**: *Countable* (exact quantity) and *Bulk*
  (Enough / Low / Restock).
- **Spreadsheet-style editing**: the dashboard table is inline-editable —
  click a cell, type, it autosaves — plus CSV export/import for bulk edits.
- **Full audit log**: every create, edit, delete, and alert is recorded with
  item ID, name, quantity/availability, type, threshold, timestamp, and who
  did it.
- **Low-stock alerts**: an always-accurate banner on the dashboard, plus
  optional email alerts (via Resend) when an item crosses its threshold.
- **Configurable subteams**: MECH/ELEC/SOFT/etc. aren't hardcoded — add your
  own from the Add Item page.

## Project layout

```
app/
  page.tsx              Dashboard (editable inventory table)
  add/page.tsx           Add Item page
  logs/page.tsx           Change log / audit history
  api/
    items/                GET (list, filterable) + POST (create)
    items/[itemId]/         PATCH (edit) + DELETE
    items/csv/               GET (export) + POST (bulk import)
    subteams/                GET + POST
    logs/                     GET
    cron/check-alerts/         Scheduled low-stock email sweep
components/              Inventory table, Add Item form, alert banner, nav
lib/
  db.ts                  Prisma client singleton
  id-generator.ts        Atomic [SUBTEAM]-[TYPE]-[NUMBER] ID generation
  alerts.ts               Low-stock detection + Resend email sending
  types.ts                Zod validation schemas + shared types
prisma/
  schema.prisma           Database schema
  seed.ts                  Optional starter subteams
```

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Set up a Postgres database

Any Postgres works. Easiest options:
- **Vercel Postgres / Neon** (via the Vercel dashboard: Storage tab → Create
  Database) — `DATABASE_URL` gets injected automatically when you link the
  project.
- **Local Postgres** for development — install Postgres, create a database,
  and set `DATABASE_URL` yourself.

Copy `.env.example` to `.env` and fill in `DATABASE_URL`:

```bash
cp .env.example .env
```

### 3. Push the schema

```bash
npm run db:push
```

This creates the `Subteam`, `Counter`, `Item`, and `Log` tables. For a more
production-grade workflow with migration history, use `npm run db:migrate`
instead (creates a `prisma/migrations` folder you'd commit).

### 4. (Optional) Seed starter subteams

```bash
npm run db:seed
```

Adds MECH / ELEC / SOFT / BUS as starting points — edit `prisma/seed.ts` or
just skip this and add your own subteams from the Add Item page instead
(click "+ New subteam").

### 5. Run it

```bash
npm run dev
```

Visit `http://localhost:3000`.

## Deploying to Vercel

1. Push this project to a GitHub/GitLab/Bitbucket repo.
2. In Vercel: **Add New Project** → import the repo.
3. **Storage tab** → Create Database → Postgres (Neon-backed). Link it to the
   project — this sets `DATABASE_URL` for you automatically.
4. Deploy. The build script (`prisma generate && next build`) generates the
   Prisma client and builds the app. First deploy will have no tables yet —
   run `npx prisma db push` once locally against the production
   `DATABASE_URL` (or add a one-off Vercel deployment step) to create them.
5. (Optional) Set `RESEND_API_KEY`, `ALERT_EMAIL_TO`, and `ALERT_EMAIL_FROM`
   in Vercel's Environment Variables if you want email alerts — see below.
6. (Optional) Set `CRON_SECRET` to a random string — Vercel Cron will send it
   automatically to authenticate the scheduled `/api/cron/check-alerts`
   sweep defined in `vercel.json`.

## Email alerts (optional)

Without any setup, low-stock items still show up clearly in the dashboard's
alert banner — that's always accurate and needs nothing configured.

To *also* get emailed when something crosses its threshold:

1. Create a free account at [resend.com](https://resend.com) and grab an API key.
2. Set these in `.env` (local) or Vercel's project settings (production):
   ```
   RESEND_API_KEY=re_xxxxxxxx
   ALERT_EMAIL_TO=you@example.com,teammate@example.com
   ALERT_EMAIL_FROM=Inventory Alerts <alerts@yourdomain.com>
   ```
3. Alerts fire automatically the moment an item is edited into a low-stock
   state, and a daily cron sweep (`vercel.json`, 1pm UTC by default — edit
   the cron schedule to suit your timezone) catches anything that slipped
   through, e.g. from a CSV import.
4. Each item only re-alerts once it's restocked above threshold and dips
   again — you won't get spammed with the same alert every day.

## How the ID scheme works

`[SUBTEAM_ID]-[PART/TOOL]-[NUMBER]`, e.g. `MECH-PART-001`, `ELEC-TOOL-014`.

The number comes from an atomic per-(subteam, category) counter in the
database (`Counter` table) — every new item does one atomic
increment-and-read, so concurrent submissions from different people never
collide on the same ID. Numbers are zero-padded to 3 digits and grow
naturally past 999 without wrapping or truncating.

New items can only be created from the Add Item page — this keeps the ID
scheme intact. CSV import and the inline table editor can only *update*
existing items (matched by their ID), never create new ones.

## Countable vs. Bulk

- **Countable**: exact quantity on hand + a numeric low-stock threshold.
  Alerts fire once quantity ≤ threshold.
- **Bulk**: no exact count, just a bucket — *Enough*, *Low*, or *Restock*.
  Alerts fire immediately when set to Low or Restock.

Both types share the same ID scheme, logging, and location/notes fields —
they're just two different ways of representing "how much is left."

## A note on dependency versions

This was built and verified against Next.js 16.3.3, Prisma 5.x, and
ESLint 9 as of the time it was put together. If you're picking this up
later, it's worth running `npm outdated` and updating — especially Next.js,
since framework security patches land regularly. `npm run build` runs
`prisma generate` first, so as long as your build environment has normal
internet access (Vercel's does), that part is zero-maintenance.
