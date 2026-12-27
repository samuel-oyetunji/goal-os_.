# Goal OS

Goal OS is a personal goal-management application built with Next.js, TypeScript, Supabase/PostgreSQL and Recharts. The current implementation includes a light analytics dashboard, authentication, goal creation and editing, editable/deletable actual progress records, per-goal cumulative charts, recurring-rule creation/editing, weekly weekday selection, a rolling 90-day occurrence seed, and a Vercel Cron endpoint that extends the schedule.

## Stack

- Next.js 15 / React 19 / TypeScript
- Tailwind CSS and Lucide icons
- Supabase Auth + PostgreSQL with Row Level Security
- Recharts for data-backed visualizations
- date-fns for calendar recurrence calculations
- Vitest for unit tests

## Run locally

1. Install Node.js 20.9+.
2. Install dependencies: `npm install`.
3. Copy `.env.example` to `.env.local` and set your Supabase project URL and anon key.
4. Apply all migrations in `supabase/migrations/` in filename order (or link the project and run `supabase db push` using the Supabase CLI).
5. In Supabase Authentication settings, configure the site URL (for local development: `http://localhost:3000`) and email confirmation behaviour.
6. Start the app: `npm run dev`.
7. Visit `http://localhost:3000/auth` and create your account.

## Tests

Run `npm test`.

## Current implementation boundary

Implemented now:

- Private account sign-up/sign-in using Supabase Auth.
- Goal creation persisted to PostgreSQL, including parent-goal relationships for nested subgoals.
- Goal list and detail views backed by database queries, with child-goal progress summaries.
- Actual progress entry creation and history.
- Deterministic progress calculation utilities.
- Daily, weekly, monthly and yearly recurrence date generation.
- Recurring rule creation and editing, weekly weekday selection, and idempotent seeding of scheduled occurrences for the next 90 days.
- A daily Vercel Cron route (`app/api/cron/recurrence/route.ts`) that extends the rolling 90-day horizon, marks overdue commitments missed, and applies the selected current-month redistribution policy using each profile's timezone.
- Goal editing, progress-entry editing/deletion, and cumulative per-goal progress charts.
- Month-by-month planning with editable session scores and database synchronization into goal progress history.
- Dashboard, calendar, today and analytics views backed by user data.

Not yet implemented and deliberately not represented as complete:

- Weekly/monthly review workflows, push notifications, bank integrations and AI assistant.
- Per-goal normalized analytics (values from unlike units must not be summed and interpreted as a single meaningful score).

The daily scheduled function marks overdue pending commitments as missed and, when selected, redistributes their planned value across remaining pending commitments in the current local calendar month. If no eligible commitments remain, the missed value remains visible in the history as a deficit. The function is idempotent when it seeds future occurrences.

## Security notes

- Never put a Supabase service-role key in a `NEXT_PUBLIC_*` variable or browser code.
- RLS policies scope each table to `auth.uid()`.
- Keep validation on the server for any future privileged mutations and scheduled jobs.
- For a production deployment, add rate limits, error monitoring, database backup policy and an audit review.

## Project structure

```text
app/
  (app)/             Authenticated workspace routes, including /monthly
  auth/              Sign in / sign up
components/
  dashboard/         Data-backed dashboard
  goals/             Goal creation components
  layout/            Responsive application shell
  planning/          Monthly plan/session components
lib/
  calculations/      Pure deterministic calculations
  recurrence/        Recurrence date generation
  supabase/          Supabase browser client
supabase/migrations/ PostgreSQL schema and RLS
 tests/              Unit tests
```

## Deploy to Vercel

1. Push this project to GitHub and import the repository into Vercel (or link it with the Vercel Git integration).
2. Vercel detects Next.js automatically. `vercel.json` schedules `/api/cron/recurrence` daily at 02:00 UTC.
3. Add these environment variables in **Project → Settings → Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never prefix it with `NEXT_PUBLIC_`)
   - `CRON_SECRET` (a long random secret used to authenticate the scheduled endpoint)
4. The Supabase database is already provisioned and the five migrations in `supabase/migrations/` have been applied to the connected project.
5. Set the Supabase Auth Site URL to your Vercel production URL and add the local/production redirect URLs.
6. Deploy. The Vercel Cron invokes the authenticated endpoint daily at 02:00 UTC; it uses each profile's timezone and safely upserts future occurrences.

Do not commit service-role or cron secrets, and do not paste them into chat.

## Monthly planner

The monthly planner is available at `/monthly`. It lets you select an active goal, choose a month, select any start/end dates inside that month, and choose recurring weekdays (for example Monday-Friday). Leave every weekday unselected to schedule every calendar day in the selected date window. Each goal can have its own plan per month; month-to-month plans can differ without rewriting earlier months. The monthly planner schema is included in migrations 003 and 004.

The monthly planner saves plan definitions and persists the selected session dates. You can record, edit and clear an actual score for each session. Migration `202612270004_monthly_progress_sync.sql` links those scores to the canonical progress history, so goal totals and per-goal charts update when monthly session scores change. Scheduled sessions are commitments, not proof of a financial transfer; only a recorded actual score updates goal progress.
