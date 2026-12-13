# Demo script (10 minutes)

> **With Supabase connected** (`.env.local` filled in): you need internet, there are no
> **Owner** / **Dispatcher** buttons and no **Reset demo data**. Sign in as
> `superadmin@example.com` with your `SEED_SUPER_ADMIN_PASSWORD`. The steps below that mention
> offline use or reset apply to local demo mode only.

## Before the meeting (5 minutes)

1. `npm run build && npm run preview`, then open **http://localhost:4173** in one tab.
2. Sign in with **Owner**, then click **Reset demo data** (bottom left) and confirm. All dates are now relative to today.
3. Make the window at least 1280 px wide. The reset leaves you on the login page, which is where you start.

No internet is needed in local demo mode. Reset again after every rehearsal.

Keep the laptop plugged in and awake (in a terminal: `caffeinate -di`).

To refresh the fallback screenshots with the meeting's date: `DEMO_SHOTS=1 npm run test:e2e -- demo`.

## Walkthrough

### 1. Log in (0:30)
Click **Owner**.
> "Each person has their own login. Only the owner can add users."

Say that this one-click button exists only in the demo.

### 2. Dashboard (1:30)
Point at today's counts, unpaid invoices, free trucks and drivers, and "Expiring within 30 days".
> "This is the morning view: what is not assigned yet, who owes you money, and what expires soon."

### 3. Upload a slip (2:30)
**New load** → **Printed order slip**.
> "A client sends a slip. You photograph it, and the form fills itself in."

Point at the **Sample reading** badge and say it plainly:
> "Today this is a prepared sample. Live reading of your own slips is the next step, and we would test it on your paperwork. Unclear fields are highlighted, and nothing is saved until you confirm."

Check the values: Maple Sample Excavating, 3 loads at $325. Click **Confirm and create load**. Note the load number.

If asked about messy handwriting: repeat with **Handwritten load ticket**, show the amber fields, then **Start over**. Do not save it.

### 4. Assign (1:30)
You are on the dispatch board. On the right, under **Drivers**, drag **Avery Testwell** onto the new card. Switch to **Trucks** and drag **T-101** onto it. The card moves to **Assigned**.
> "The system will not let you book one driver or truck twice for the same time."

If dragging misbehaves: use **Assign** on the card and pick from the lists.

### 5. Work the load (1:00)
Click **Start** on the card, then **Complete**.
> "One click at each step, with the time and person recorded. Made a mistake? Undo."

### 6. Invoice (1:30)
**Invoicing** → **Maple Sample Excavating Inc.** → untick **Select all loads** → tick your load.
Total: **$975.00 + HST $126.75 = $1,101.75**.
> "Tax follows the destination province. A load cannot be billed twice."

**Generate invoice** (confirm) → **Download PDF**.

### 7. Record the cheque (0:45)
**Record cheque** → Cheque number `10045` → **Record payment**. The balance shows $0.00 and **Paid**.

### 8. Close (0:45)
Click the load link on the invoice to show its history, then ask:
> "Which part of this takes you the most time today?"

Then use the questions in `DISCOVERY.md`.

## If something goes wrong

| Problem | Do this |
|---|---|
| No internet | Nothing: local demo mode works offline |
| Slip step fails | **Start over** → **Enter manually**: client Maple Sample Excavating Inc., pickup `Pit 4, Milton`, destination `85 Gravel Road, Mississauga`, today 17:00 to 19:00, 3 loads, $325 |
| Page looks stuck on "Starting up" | Reload once |
| Data looks wrong | **Reset demo data**, then sign in again (about 10 seconds) |
| App will not start | Show the screenshots in `docs/demo-fallback/` |

## Do not promise

Compliance with any regulation, live slip reading accuracy, payroll deductions, accounting sync, GPS or a mobile app. These are later phases.
