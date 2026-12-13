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

Seeded with fictional demo data. Checked on 2026-12-13 in Chromium against the real project:
all three logins, every main page as owner, sample slip → assign → complete → invoice → PDF →
cheque, stored slip display, driver/admin access limits. The test left load L-1123 and invoice
INV-1027 (paid). The `tests/e2e` suite still runs in local mode only.

Still unverified: live slip reading (no Anthropic key), password reset email, adding users from
Settings, uploading your own files other than the sample slip.

## Browser OCR (2026-12-13)

Slips (New load) and vendor invoices (Vendor page → Read an invoice) are read in the browser when
no Anthropic key is set. Tested in local mode with generated files only, not real paperwork.
Going live needs, in order: apply migration `20261213000001_ocr_reading_source.sql` to Supabase,
then push `main`. Next: tune the field rules on the user's real slips and invoices.

## Next session (note left 2026-12-13)

Live at https://nishanholdings.vercel.app (Vercel builds from `main`; sign-in checked).
Sign in as `superadmin@example.com` or `admin@example.com`, passwords in `.env.local`.

To do, when the user wants:
1. Supabase → Authentication → URL Configuration: set the site URL and add `/reset-password`
   (not confirmed done).
2. Create the user's own admin login, then remove demo records before entering real data.
3. Claude slip reading (optional, later): needs an Anthropic API key.
4. The GitHub repository is public; the user may want it private.
