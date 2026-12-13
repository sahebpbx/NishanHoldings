# Discovery notes: dump hauling operations

Fictional company name used in the demo: Northline Haulage. Research date: December 12, 2026.

## Workflow, from client order to cheque received

| Step | Today (assumed, to confirm with the client) | In the app |
|---|---|---|
| 1. Order arrives | Phone, text, email or a paper slip | Photograph or upload the slip; the form is pre-filled for review |
| 2. Schedule | Whiteboard or spreadsheet | Dated load on the dispatch board |
| 3. Assign | Calls and texts | Drag driver, truck and trailer onto the load; double-booking is blocked |
| 4. Haul | Paper ticket in the cab | Start and Complete, with actual times recorded |
| 5. Ticket back to office | Collected at end of day or week | Original slip stays attached to the load |
| 6. Invoice | Retyped into accounting or a template | Completed loads selected by client; tax and totals calculated; PDF |
| 7. Get paid | Cheque matched to invoices by hand | Cheque number, amount and image recorded against the invoice |
| 8. Pay drivers | Hours or kilometres added up by hand | Gross pay from completed loads; CSV for payroll |

## Pain points this removes

- Lost or late slips, and revenue that is never billed.
- Retyping the same load into the schedule, the invoice and the pay sheet.
- Two jobs booked on one truck or driver.
- Expired licence, insurance or inspection noticed too late.
- Not knowing which invoices are unpaid.
- Arguments about what was hauled, when and by whom.

## Competitor features to consider for later phases

Taken from each vendor's own marketing pages. We have not tried the products.

| Product | Features it advertises |
|---|---|
| [Dump Truck Dispatcher](https://dumptruckdispatcher.com/) | Quotes, dispatch, tickets, invoicing, driver pay; lists Canada |
| [LoadTraxx](https://loadtraxx.com/) | E-tickets with photos, rate engine, QuickBooks and Spectrum exports |
| [HaulzSoftware](https://www.haulzsoftware.com/home-1) | Real-time e-tickets, driver and carrier pay |
| [ED Trucking Software](https://edtruckingsoftware.com/) | Dispatch, hauler settlements |

Candidate phases, in suggested order: driver mobile app with e-tickets and photos; accounting integration; customer quotes and portal; GPS tracking; subcontractor settlements; payroll deductions and T4s.

## Ontario excess soil: O. Reg. 406/19 hauling records

Section 18 requires whoever hauls excess soil to have certain information in transit and to add more on delivery. We read it in a [consolidated copy](https://ontariosoilmanagement.ca/resources/R19406_e.pdf) dated January 1, 2021 (showing text effective January 1, 2022), not on the [official e-Laws page](https://www.ontario.ca/laws/regulation/190406), which could not be fetched.

- In transit: loading location; loading date and time; quantity; a contact for inquiries; hauler company, driver name and plates; deposit location.
- On arrival: deposit date and time; receiving person's name and phone; their declaration; a copy given to them.

**Unverified:** later amendments, including additional items for salt- or asphalt-impacted soil and a two-year retention period.

The app has optional fields for most of these (including receiver name and phone). This is a selling point for keeping records in one place. **It does not make anyone compliant**, and the client should confirm obligations with their own advisor.

## GST/HST

The rate on a freight service follows the **destination** ([CRA place of supply](https://www.canada.ca/en/revenue-agency/services/forms-publications/publications/3-3-7/plc-spply-prvnc-trnsprttn.html)). Rates used by the app, from [canada.ca](https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/gst-hst-businesses/charge-collect-place-supply.html):

| Destination | Rate |
|---|---|
| Ontario | HST 13% |
| Nova Scotia | HST 14% (since April 1, 2025) |
| New Brunswick, Newfoundland and Labrador, PEI | HST 15% |
| Alberta, Saskatchewan, Manitoba, Quebec | GST 5% |

BC and the territories were not on the page we checked: **unverified**. Provincial sales taxes (PST, QST) are not handled. Clients can be marked zero-rated. The client's accountant should confirm the settings.

## Questions to ask the client

1. How do orders arrive today, and what share are paper slips? Can we have real samples (with names removed)?
2. Do you price per load, per tonne, per hour or per kilometre? Are there fuel surcharges or waiting time?
3. Do you use subcontractors or owner-operators?
4. Which provinces do you deliver into? Do you haul excess soil?
5. What accounting and payroll software do you use?
6. How are drivers paid: hours from where to where, or distance?
7. Who needs logins, and should drivers update loads from their phones?
8. Do invoices need your own layout, a PO number or attached tickets?
9. Are you paid only by cheque, or also by e-transfer or EFT?
10. How long must records be kept, and where are you comfortable storing them?
