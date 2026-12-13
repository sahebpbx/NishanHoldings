# Progress

## Now (2026-12-12)

Milestones 1–7 are built and run in **local demo mode** (database in the browser). The user said
to skip the Supabase connection for now. Milestone 8 is done: five test rounds plus a final
verification run (see `docs/TEST_REPORT.md`).

## Setup

- [x] Spec, `CLAUDE.md`, `.gitignore`, `.env.example`, git
- [ ] Setup answers: company name/logo, Supabase project, Anthropic key, units, province, meeting
      date. Defaults in use: "Nishan Holdings LTD.", km, Ontario, sample slip mode.

## Milestones

- [x] 1. Scaffold, design system, app shell, login, roles, schema, RLS, seed
- [x] 2. Fleet, drivers, clients
- [x] 3. Dispatch and load detail
- [x] 4. Slip upload and reading (samples in `samples/`)
- [x] 5. Dashboard
- [x] 6. Invoicing and payments
- [x] 7. Driver pay, vendors, reports, settings
- [x] 8. Testing loop (results in `docs/TEST_REPORT.md`), polish, demo script

## Deliverables

- [x] `README.md`
- [x] `docs/DISCOVERY.md`
- [x] `docs/DEMO_SCRIPT.md`
- [x] `docs/TEST_REPORT.md`
- [x] Final summary: works / mocked / not built / unverified

## Supabase (2026-12-13)

Project `nishanholdings` (ref `rvlyugwjpnaktepyqkqu`) is linked. Done and checked: 3 migrations
(19 tables, all with row level security; 4 views; 4 storage buckets), both Edge Functions
deployed, public sign-up off, signed-out calls refused.

Waiting on the user: in `.env.local`, the real secret key (it held the publishable key) and seed
passwords of 12+ characters. Then `npm run seed`, and test sign-in, screens, storage and roles.

Still unverified: live slip reading (no Anthropic key), password reset email.
