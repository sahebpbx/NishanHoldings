# Testing loop: prove the demo works

Test the app on the local server like a skeptical client would. Run **at least 3 and at most 5 rounds**. Stop early only after round 3 or later, when two rounds in a row have no failures.

## Before round 1

- Write Playwright tests for every flow below, using the seeded test accounts read from local env files
- Confirm `.env.local` points to the demo Supabase project, not a real production one

## Each round

1. Reset and seed the demo data
2. Run type check, lint, unit tests and production build
3. Start the app and run all Playwright tests
4. Open the app in a real browser and click through it yourself. Take screenshots at desktop (1440px), tablet (768px) and phone (390px) widths, in light and dark, and **look at them**.
5. Check the browser console and network tab for errors and failed requests
6. Append the results to `docs/TEST_REPORT.md`: round number, passed, failed, fixed
7. Fix root causes. Never delete, skip or weaken a test to make it pass.

## Flows to verify

1. Sign in, wrong password, sign out, password reset request, protected route redirect
2. Super admin creates an admin and promotes a driver. An admin cannot do either.
3. Add, edit and archive a truck, trailer, driver, client, contract and vendor purchase
4. Upload the printed and the handwritten sample slips, correct a field, save, reopen and view the original slip
5. Upload a bad file and simulate a reading failure. Manual entry still works.
6. Assign by drag and drop and by dropdown. Double-booking and overweight warnings appear.
7. Status moves assigned → wip → completed. Illegal jumps are rejected by the database.
8. Dashboard today view and date range, including future loads
9. Generate an invoice, check totals and tax by hand for one Ontario and one Alberta load, download the PDF, record a cheque with image
10. The same load cannot be invoiced twice
11. Run driver pay for one hourly and one distance-based driver and check the maths by hand
12. Refresh on every route, empty states, slow network, double-clicking submit buttons

## Security checks, every round

- A signed-out request with the publishable key cannot read or write any table or file
- A driver test account can only see its own loads
- The built `dist/` folder contains no secret key or Anthropic key

## Finish

Run the demo script from `docs/DEMO_SCRIPT.md` twice from a fresh reset. Then report what passed, what still fails and what was not tested. If anything on the demo path fails after round 5, say so clearly and suggest how to avoid it in the meeting.
