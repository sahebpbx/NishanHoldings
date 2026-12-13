# Nishan Holdings LTD.: dump hauling operations (demo)

Dispatch, slip reading, invoicing, cheques and driver pay for a dump hauling company. All names and data are fictional.

## Run it now (local demo mode)

Needs Node 22.12 or newer (developed on Node 26).

```sh
npm install
npm run dev          # http://localhost:5173
```

Sign in with the **Owner** or **Dispatcher** button on the login page.

With no Supabase keys, the app runs a Postgres database inside the browser (PGlite) from the same SQL migrations. Know its limits:

- **It is not secure.** Data and rules live in the browser. Use it for demonstrations only.
- Data is per browser and per address: `localhost:5173` and `localhost:4173` are separate.
- Use one tab.
- **Reset demo data** (bottom of the sidebar) gives a fresh set dated from today.
- Without an Anthropic key, slips and vendor invoices are read by OCR in your browser (Tesseract.js). Check every highlighted field: it works for clear printed text and is unreliable on handwriting. The two bundled samples are not read; they are prepared answers badged **Sample reading**.
- Password reset shows a link on screen; no email is sent.

For a meeting, use the production build: `npm run build && npm run preview` (http://localhost:4173).

## Connect Supabase

The migrations and both functions have been applied to a real project; seeding, sign-in and the screens have **not** been verified against it yet. Use a new or disposable project.

1. Create a project at supabase.com.
2. `cp .env.example .env.local`, then fill in the URL, publishable key, secret key and three passwords of at least 12 characters. `.env.local` is git-ignored. Do not share these values.
3. Create the database and functions:

   ```sh
   npx supabase login
   npx supabase link --project-ref YOUR-PROJECT-REF
   npx supabase db push --remote
   npx supabase functions deploy admin-users --use-api
   npx supabase functions deploy read-slip --use-api
   ```

4. **Turn off public sign-up:** in the dashboard, Authentication → Sign In / Providers → turn off "Allow new users to sign up" ([docs](https://supabase.com/docs/guides/auth/general-configuration); the menu label can differ between dashboard versions).
5. **Password reset:** in Authentication → URL Configuration, set the site URL and add `http://localhost:5173/reset-password` (and your real address) to the redirect URLs. Set up your own SMTP before relying on reset emails.
6. `npm run seed` creates the demo users and data. It is safe to run twice and removes only what it created. Existing users keep their passwords.
7. `npm run dev`.

A first real administrator without demo data: add the user under Authentication → Users, then run in the SQL editor:

```sql
update public.profiles set role = 'super_admin', active = true where email = 'you@yourcompany.ca';
```

### Live slip reading

Put the key in `supabase/.env.local` (git-ignored) as `ANTHROPIC_API_KEY=...`, then:

```sh
npx supabase secrets set --env-file supabase/.env.local
```

The model (`claude-opus-5-5`), effort and timeout are in `supabase/functions/read-slip/config.ts`. Server-side refusal fallbacks are enabled, so a request the first model declines may be answered by another Claude model. Each reading is billed to your Anthropic account. Slips contain names and addresses: tell your client they are sent to Anthropic for reading.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm run preview` | Production build, and serve it |
| `npm run typecheck` / `npm run lint` | Static checks |
| `npm test` | Unit tests, including database rules and access control |
| `npm run test:e2e` | Browser tests in local demo mode (first: `npx playwright install chromium`) |
| `npm run check:bundle` | Fails if `dist/` contains a server secret |
| `npm run samples` | Redraw the sample slips with today's date (dev server must be running) |
| `npm run seed` | Demo users and data in Supabase |

The browser tests expect no Supabase keys in `.env.local`, because they use the in-browser database.

## Layout

| Path | Contents |
|---|---|
| `supabase/migrations/` | Schema, business rules, row level security |
| `supabase/functions/` | `read-slip`, `admin-users` |
| `src/lib/backend/` | One interface, two implementations (Supabase and local) |
| `src/features/` | Screens |
| `src/seed/` | Demo data |
| `docs/` | Discovery notes, demo script, test report |

Company name and logo text are in `src/config/brand.ts`; company details and tax rates are under Settings.

## Roles

| Role | Access |
|---|---|
| Super admin | Everything, including users |
| Admin | All operations |
| Driver | No office screens yet. The database already limits drivers to their own loads, ready for a mobile app |

## Not built (future phases)

Native or mobile driver app, GPS tracking, payroll deductions and T4s, accounting integrations, customer portal and quotes, subcontractor settlements, PST/QST, emailing invoices, public website.

The app makes no compliance claim for O. Reg. 406/19 or any other rule.
