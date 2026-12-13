# Test report (December 12, 2026)

Everything here was run in **local demo mode** (database in the browser), in **Chromium only**, on this Mac. Nothing was run against a real Supabase project.

## Result

The final run passed: type check, lint, 22 unit tests, 29 browser tests, production build, secret scan of `dist/`, and a screenshot pass with no console, network or sideways-scroll problems. The demo script passed twice from a reset with all outside network requests blocked.

The loop's early-stop condition (two rounds in a row with no failures) was **never met**. All five rounds were used, and rounds 4 and 5 each found a real bug. The final run is a verification after the last fix, not a sixth round.

After the final run, one change was made: right-aligned number headings on the invoice PDF. Type check, lint, unit tests, the invoice and demo browser tests, the build and the secret scan were rerun and passed.

## Rounds

Each browser test starts in a fresh browser profile, so each starts from a freshly seeded database. "Passed/failed" counts browser tests; unit tests (22/22), type check, lint, build and secret scan passed in every round.

| Round | Passed | Failed | What failed, and the fix |
|---|---|---|---|
| While writing the tests | 16 | 5 | **App:** double-clicking Create made two loads; the header overflowed on phones. **Tests:** drag aimed off screen, two buttons matched one selector, a heading was read before the page changed |
| 1 | 21 | 0 | Afterwards an accessibility scan was added: account button name and tab panels failed it (fixed). Archiving contracts and purchases was missing (built) |
| 2 | 26 | 1 | **Test:** a selector matched the new archive button |
| 3 | 25 | 2 | **Test:** drag re-grabbed a card 40 ms after dropping it, inside the drag library's 50 ms window; same selector problem again |
| 4 | 25 | 3 | Two timeouts because the Mac went to sleep mid-run (system log). **App:** a reload soon after a change could lose it and sign the user out |
| 5 | 25 | 3 | **App:** picking a driver then a truck quickly dropped the driver (caused partly by slower saving from the round 4 fix) |
| Final verification | 29 | 0 | None |

Also: one sign-in timed out once (over 60 s) before round 1. Twelve repeated first-time sign-ins took about 4 s each and the cause was not found. The drag, keyboard and invoicing tests were repeated four times each (32/32).

No test was deleted, skipped or had an assertion weakened. Test changes made selectors exact, waited for the drop animation, and added checks.

## Flows covered

| # | Flow | Covered by |
|---|---|---|
| 1 | Sign in, wrong password, sign out, reset, protected routes | `auth.spec.ts` |
| 2 | Super admin creates and promotes; admin cannot | `auth.spec.ts`, `db.test.ts` |
| 3 | Add, edit, archive records | `records.spec.ts` |
| 4 | Both sample slips, correct, save, view original | `slips.spec.ts` |
| 5 | Bad files, simulated reading failure, manual entry | `slips.spec.ts` |
| 6 | Drag and dropdown assignment, warnings | `dispatch.spec.ts` |
| 7 | Status flow; illegal jumps rejected by the database | `dispatch.spec.ts`, `db.test.ts` |
| 8 | Dashboard today and date range | `screens.spec.ts` |
| 9 | Ontario and Alberta invoices, PDF, cheque | `money.spec.ts` |
| 10 | No double invoicing | `money.spec.ts`, `db.test.ts` |
| 11 | Hourly and distance driver pay | `money.spec.ts` |
| 12 | Refresh, empty states, slow network, double submit | `screens.spec.ts`, `slips.spec.ts` |
| Demo | `DEMO_SCRIPT.md` step by step, offline | `demo.spec.ts` |

Widths 1440, 768 and 390 px in light and dark were screenshotted. WCAG 2.1 AA was scanned automatically on the main screens in both themes.

Hand check of tax: Ontario 2 × $325 = $650.00, HST $84.50, total $734.50. Alberta 1 × $450 = $450.00, GST $22.50, total $472.50.

## Security checks

| Check | Result |
|---|---|
| Signed-out access to tables and files | Refused in the in-browser database (`db.test.ts`). **Not tested with a real publishable key** |
| Driver sees only own loads | Passed in the in-browser database; the web app shows drivers no office screens |
| No server secret in `dist/` | Passed (`npm run check:bundle`). There are no real keys on this machine yet, so rerun after adding them |

Local demo mode is not a security boundary.

## Not tested

- Supabase: migrations, seed, Edge Functions, storage policies, password reset email.
- Live slip reading. No API call was made; its accuracy is unknown.
- Safari, Firefox, real phones and tablets (including touch dragging).
- Screen readers. Automated scans do not find every accessibility problem.
- Two users or two tabs at once, and large data volumes.
- PDF with many pages or zero-rated lines (one single-page invoice was checked by eye).

## Demo path

Nothing on it is failing. To reduce risk in the meeting: use the production build, one tab, keep the laptop plugged in and awake, and reset demo data beforehand.
