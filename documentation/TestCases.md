# BillFlow manual system test cases

**EER4189 Software Design in Group · Team 61 · Final project mentor review**

BillFlow supports Chethaka Lakshitha’s freelance work alongside his day job. The test run follows a website build from deposit to delivery and month-end reconciliation. A second workspace covers software consulting billed after delivery. The clients, vendors, amounts, credentials, and attachments below are fictional test data.

## Test setup

- Use a disposable BillFlow installation or an empty test workspace with room for two profiles. Run `TC-01` through `TC-10` in order. For a retest, reproduce the case’s starting state in a clean workspace to avoid duplicate records and inflated totals.
- Run the financial cases on the same local calendar day. **D** is the day of the test run. Use D for invoice issue dates, client payment dates, vendor payout dates, and current-month expenses. **P** is the last calendar day of the previous month. Use D + 7 calendar days for the website invoice due date. Record the actual dates on the run sheet.
- Prepare two local sample PDFs or PNGs. Put `DEMO-ADV-01`, D, and `LKR 50,000.00` on `advance-slip`. Put `Cloud Hosting`, D, and `LKR 3,200.00` on `hosting-receipt`. Use a temporary invoice export folder. Keep delivery and billing contacts as test values and complete handoffs inside BillFlow.
- Start with the build’s default Overview layout, or add the Gross Invoiced, Collected, Outstanding, Profit after Costs or Net Profit, and Cash Flow widgets. Record the BillFlow version and channel shown by the build, the OS, and the tester. Repeat the run on each platform for which results will be reported.
- Compare each observed result with the expected result. Record **Pass**, **Fail**, or **Blocked**, with a screenshot, file, or short observation and any defect ID. All cases start as **Not run**.

## Coverage and traceability

The requirement IDs refer to Team 61’s *Business Project Proposal & Software Requirements Specification*, §3.1, pp. 16–18. The cases use the current desktop workflow. The SRS describes an invoice-save task prompt, a three-column board, and payout posting to OPEX. The current workflow offers task creation after the advance, uses four board stages, and accounts for paid contractor costs through the payout ledger. The SRS Appendix B labels profit as `REQ-ANA-04`. Section 3.1.12 assigns profit to `REQ-ANA-03` and overdue invoice tracking to `REQ-ANA-04`.

| ID | Scenario | SRS or current project scope |
| --- | --- | --- |
| TC-01 | Separate web development and consulting workspaces | `REQ-ADM-02` for default currency. Profile isolation and access are covered by `AGENTS.md`, Workflow D. |
| TC-02 | Set up a website client and reusable service rates | `REQ-CLI-01`, `REQ-CAT-01` |
| TC-03 | Issue a website invoice with a 50% deposit and export its PDF | `REQ-CAT-02`, `REQ-INV-01`, `REQ-INV-02`, `REQ-INV-03`, `REQ-INV-04`, `REQ-PDF-01`, `REQ-PDF-02`, `REQ-PDF-03` |
| TC-04 | Record the deposit and create the linked tasks | `REQ-INV-03`, `REQ-INV-07`, `REQ-TSK-01`, `REQ-TSK-05` |
| TC-05 | Delegate a deliverable and settle the contractor in two installments | `REQ-OUT-01`, `REQ-OUT-02`, `REQ-OUT-04`, `REQ-OUT-05`, `REQ-OUT-06` |
| TC-06 | Hand over the website and collect the final balance | `REQ-TSK-03`, `REQ-TSK-04`, `REQ-SUB-01`, `REQ-SUB-03`, `REQ-INV-07` |
| TC-07 | Bill finished consulting work in one USD invoice | `REQ-INV-01`, `REQ-TSK-05`. Task-first billing is covered by `AGENTS.md`, Workflow B. |
| TC-08 | Track hosting and software expenses by month | `REQ-EXP-01` |
| TC-09 | Reconcile monthly revenue, costs, and profit | `REQ-ANA-01`, `REQ-ANA-02`, `REQ-ANA-03` |
| TC-10 | Capture a follow-up job offline and reopen the workspace | Local AI and local persistence in `AGENTS.md`, §§1, 3, and 5. |

## Manual test cases

### TC-01 · Separate web development and consulting workspaces

**Scenario.** Chethaka keeps fixed-price website projects and software consulting in separate workspaces.

**Precondition and data.** At least two profile slots are free. Use `Web Design & Development` with default currency LKR and `Software Consulting` with default currency USD. Use the test password `ConsultDemo27` for Consulting.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | From the profile picker, choose **Add Profile**. Complete onboarding for `Web Design & Development`, choose LKR, and open BillFlow. Skip optional integrations. | The web workspace opens. A new invoice with no client selected defaults to LKR. Close it without saving. |
| 2 | Use **Switch Profile** to add `Software Consulting`. Set USD and enable password protection. If needed, set the password from profile access settings after creation. In Consulting, add client `Harbor Systems` with `billing@harbor.example.com` and USD. | Consulting opens in USD. Its Clients list contains `Harbor Systems`. |
| 3 | Switch back to Web Design & Development and search for `Harbor Systems` in **Clients**. | The client search returns no match. The web workspace still defaults to LKR. |
| 4 | Switch to Software Consulting. Try `ConsultDemo28`, then unlock with `ConsultDemo27`. | The wrong password leaves the workspace locked. The correct password opens Consulting and `Harbor Systems` is still there. |

**Evidence.** Capture the failed unlock and the client search in each profile. Omit the entered passwords from screenshots.

### TC-02 · Set up a website client and reusable service rates

**Scenario.** A local café commissions a responsive website and a booking form.

**Precondition and data.** Use the Web Design & Development profile. Client `Palm Grove Café`, contact `Maya Silva`, currency LKR, delivery folder `https://drive.google.com/drive/folders/billflow-qa-palm-grove`. Use the test email in the steps below.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Open **Clients → Add Client**. Fill the client fields, enter `billing@` as the email, and try to save. | BillFlow flags the email and the client is not saved. |
| 2 | Change the email to `billing@palmgrove.example.com`, save, and reopen the client from the list. | Exactly one matching client appears. The saved contact, LKR currency, and delivery folder match the input. |
| 3 | In **Catalog → New Item**, create `Café Website Build` at LKR 80,000 per project and `Booking Form Integration` at LKR 20,000 per project. Reopen both items. | Both service rates are saved in LKR and available for selection in a new invoice. |

**Evidence.** Capture the rejected email, saved client, and two catalog items.

### TC-03 · Issue a website invoice with a 50% deposit and export its PDF

**Scenario.** Chethaka sends the café an itemized invoice before beginning the website build.

**Precondition and data.** Use the client and two rates from TC-02. Use quantity 1 per item, zero tax and discount, a 50% advance, and internal note `QA internal estimate`. Keep the client delivery link on the invoice. Use a local export directory.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Open **Invoices → New Invoice**, select `Palm Grove Café`, and add both catalog rates. Check the dates, price summary, and advance before submitting. | The currency is LKR. The due date is D + 7. The lines are LKR 80,000 and LKR 20,000. The total is LKR 100,000, the advance is LKR 50,000, and LKR 50,000 is due after the advance. |
| 2 | Choose **Create Invoice & Export PDF**. Record the assigned invoice code. | One invoice is saved. It is unpaid, with LKR 0 received and LKR 100,000 still outstanding before the first payment. |
| 3 | Open the saved PDF from the invoice after export completes. Find the document in the export folder and select text in the PDF. | The PDF opens locally. It shows the assigned code, billing details, dates, both line items, LKR 100,000 total, and LKR 50,000 advance. Invoice text is selectable. The internal estimate and private delivery link are absent. |
| 4 | In **Clients**, attempt to delete the fictional café record after the invoice is issued. Return to the invoice list after the warning. | BillFlow rejects deletion because the client has a linked invoice. Both records remain available under their original names and codes. |

**Evidence.** Save the exported PDF and a screenshot of the saved invoice. Use the same invoice code in TC-04 through TC-06.

### TC-04 · Record the deposit and create the linked tasks

**Scenario.** The café transfers the agreed deposit. Chethaka records the transfer before starting the website work.

**Precondition and data.** Use the unpaid website invoice from TC-03. Have the local `advance-slip` file ready. Use D and reference `DEMO-ADV-01` for the valid deposit.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Open **Record Payment**. Enter LKR 100,000.01, one cent above the outstanding balance, and attempt to confirm. | BillFlow rejects the amount. The invoice stays unpaid with LKR 100,000 outstanding and an empty payment history. |
| 2 | Enter LKR 50,000, add the reference and sample slip, and confirm the payment. | BillFlow offers to create tasks for the invoice after the deposit is recorded. |
| 3 | Choose **Create Tasks** in the prompt. On **Tasks**, look for both website deliverables. | The board has one `Café Website Build` card and one `Booking Form Integration` card in **To Do**. Both show the invoice reference from TC-03. |
| 4 | Return to the invoice and open its payment history and deposit slip. | The invoice is **Advance Paid**. Exactly one payment of LKR 50,000 is recorded, LKR 50,000 remains outstanding, and the sample slip opens from the payment’s details. |

**Evidence.** Capture the overpayment rejection, payment history with the attached slip, and linked cards.

### TC-05 · Delegate a deliverable and settle the contractor in two installments

**Scenario.** Chethaka outsources the booking form when his day job leaves limited time for the website project.

**Precondition and data.** Use the `Booking Form Integration` card from TC-04. Use vendor `Riverline Software QA`, fee LKR 12,000, delivery deadline D + 3, and two payouts of LKR 5,000 and LKR 7,000 dated D.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | From the task, choose **Outsource Task**. Verify the linked task and scope. Select or add the test vendor, set the fee and deadline, and save the work order. | The work order is linked to the booking task, shows the specified vendor, scope, and deadline, and has LKR 12,000 outstanding. |
| 2 | Open the work order in **Outsourcing** and choose **Download PDF Voucher**. Review the delivered work in BillFlow and set the work order to **Done**. If offered, leave the linked task update off so client handoff can be tested in TC-06. | The voucher identifies the vendor and scope and shows the agreed LKR 12,000 and delivery deadline. The order is complete with LKR 12,000 still payable. |
| 3 | In **Payouts & receipts**, record LKR 5,000 on D. Reopen the order and record LKR 7,000 on D. | After the first payout, LKR 7,000 is outstanding. After the second, the order is paid in full with LKR 0 outstanding. The ledger contains exactly two active payouts totaling LKR 12,000. |

**Evidence.** Keep the voucher and screenshots of the intermediate balance and settled payout ledger.

### TC-06 · Hand over the website and collect the final balance

**Scenario.** Chethaka reviews both deliverables, marks them submitted, and records the café’s final transfer.

**Precondition and data.** Use both linked tasks and the website invoice from TC-04 and TC-05. Use final payment LKR 50,000 on D, reference `DEMO-FINAL-01`, and handover note `Website and booking form reviewed`.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | On **Tasks**, take `Café Website Build` through **In Progress** and **Under Review**, then drag it to **Done**. | The handover dialog opens with the café’s saved delivery folder. The task retains its original invoice reference. |
| 2 | Check the delivery link in the dialog, enter the test note, and choose **Submit Work & Mark Done**. Complete the same handoff for `Booking Form Integration`. Reopen **Tasks**. | Both cards are in **Done** and the handoff details reflect submission. The invoice still has LKR 50,000 outstanding before settlement. |
| 3 | On the website invoice, open **Record Payment**, choose **Fill Full Balance**, add the final reference, and confirm. Reopen the payment details. | The invoice is **Paid**. Total payments are LKR 100,000 and the balance is LKR 0. There are exactly two LKR 50,000 payments with distinct references, and the deposit slip remains attached to the first payment. |

**Evidence.** Capture the handover dialog with the test link, completed cards, and final payment history.

### TC-07 · Bill finished consulting work in one USD invoice

**Scenario.** Chethaka bills an overseas client for a software architecture review and follow-up consultation once both are complete.

**Precondition and data.** Use Software Consulting and client `Harbor Systems` from TC-01. Use `API Architecture Review` at USD 180 and `Deployment Advisory Session` at USD 120. Use quantity 1 for each, with zero tax, discount, and advance.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Create both standalone cards in **Tasks → New Task**, assign both to `Harbor Systems`, and move them to **Done**. Complete any handoff prompt in BillFlow. | Both cards are completed and eligible for invoicing. Neither has an assigned invoice code. |
| 2 | Use **Batch Invoice** in **Done**, select both cards, choose **Create Invoice (2)**, and enter the stated rates. Turn off the upfront deposit and save the invoice. | One unpaid USD 300 invoice contains exactly the two consulting deliverables. Both cards show its assigned invoice code. |
| 3 | In a fresh invoice, open **Import Completed Tasks** and look for the two tasks. Cancel the form, switch to Web Design & Development, and look for the Consulting invoice. | The two billed tasks are unavailable for a second import. The USD invoice appears only in Software Consulting. |

**Evidence.** Capture the USD invoice, linked tasks, and completed-task import list or its empty state.

### TC-08 · Track hosting and software expenses by month

**Scenario.** Chethaka logs his freelance operating costs and keeps the hosting receipt for month-end review.

**Precondition and data.** Use Web Design & Development and LKR. Have the local `hosting-receipt` file ready. Use an expenses ledger with no earlier test entries.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | In **Expenses → Log Expense**, save `Cloud Hosting` for LKR 3,200 under Hosting on D, with the sample receipt. Open the saved receipt from the Expenses row. | The expense shows the correct date, merchant, category, and amount. The attachment opens and displays LKR 3,200. |
| 2 | Save `Developer Tools` for LKR 4,800 under Software on D, and `Backup Storage` for LKR 2,500 under Hosting on P. | Three operating expenses are listed and their amounts sum to LKR 10,500 across both months. |
| 3 | Check the two months in **Monthly Spending**. | The current month shows LKR 8,000 and the previous month shows LKR 2,500. The booking-form contractor payouts appear in their own ledger and are excluded from these operating-expense amounts. |

**Evidence.** Capture the three rows, the hosting receipt, and the two monthly values.

### TC-09 · Reconcile monthly revenue, costs, and profit

**Scenario.** Chethaka reviews the month’s website income and checks that hosting, software, and contractor costs are counted once.

**Precondition and data.** Complete TC-03 through TC-08. In Web Design & Development, the only issued invoice is LKR 100,000, the two client payments total LKR 100,000, the two contractor payouts total LKR 12,000, and operating expenses total LKR 8,000 on D plus LKR 2,500 on P.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Open **Overview** in Web Design & Development and set **Reporting period** to **Monthly**. Compare the headline figures against the invoice and payment history. | LKR 100,000 gross invoiced, LKR 100,000 collected, and LKR 0 outstanding. The USD 300 consulting invoice is absent from the web workspace figures. |
| 2 | Compare **Profit after costs** or **Net Profit** with an independent calculation. In the **Cash flow** widget, select the current month and compare cash costs against both ledgers. | Monthly profit is **LKR 80,000** (`100,000 − 12,000 − 8,000`). Current-month cash costs are LKR 20,000. The contractor cost contributes once in each respective calculation. |
| 3 | Change **Reporting period** to **All Time** and check the profit again. | Gross invoiced remains LKR 100,000. Profit is **LKR 77,500** (`100,000 − 12,000 − 10,500`), LKR 2,500 lower because P is included. |

**Evidence.** Capture the monthly and all-time Overview figures and record the independent calculations.

### TC-10 · Capture a follow-up job offline and reopen the workspace

**Scenario.** Chethaka prepares an invoice for a follow-up website request while working offline.

**Precondition and data.** Use Web Design & Development after TC-09. Use a test machine that can be disconnected during the case. Select **Standard Offline AI** in Smart Capture. Replace `<due date>` with D + 14 in the form `December 16, 2026`.

> From Maya Silva, Palm Grove Café (billing@palmgrove.example.com). Please send us an invoice for the following work, due by <due date>.
>
> 1. Seasonal menu page redesign - LKR 18,000
>
> Delivery folder https://drive.google.com/drive/folders/billflow-qa-palm-grove

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Disconnect the test machine from the internet. Open **Smart Capture**, paste the message, and choose **Extract**. | BillFlow completes extraction while offline. It identifies the café, the single deliverable, LKR 18,000, and the supplied due date. The suggested destination is a new invoice. |
| 2 | Choose **Create invoice** in Smart Capture. Compare the prefilled client, line item, currency, amount, and due date before saving. Turn off the advance, keep tax and discount at zero, save, and note the new code. | The form opens for review with the extracted values. After saving, the second website invoice totals LKR 18,000 and is unpaid. |
| 3 | Quit BillFlow completely, confirm any quit dialog, and reopen while still offline. Reopen the new invoice and spot-check the earlier invoice, linked tasks, and hosting receipt. Restore the test machine’s connection after collecting evidence. | The LKR 18,000 invoice retains its code and due date. The earlier LKR 100,000 invoice remains paid, its two tasks remain in **Done**, and the local hosting receipt still opens. |

**Evidence.** Capture the offline extraction and the saved invoice after restart. Record which previously saved records were checked.

## Execution record

**Tested by** __________  **Reviewed by** __________  **Run date (D)** __________  **Prior-month date (P)** __________

**BillFlow version / channel / build** __________  **OS / architecture** __________  **Workspace** __________

| Case | Status | Actual result and evidence reference | Defect ID or blocker |
| --- | --- | --- | --- |
| TC-01 | Not run | | |
| TC-02 | Not run | | |
| TC-03 | Not run | | |
| TC-04 | Not run | | |
| TC-05 | Not run | | |
| TC-06 | Not run | | |
| TC-07 | Not run | | |
| TC-08 | Not run | | |
| TC-09 | Not run | | |
| TC-10 | Not run | | |

## References for verification

- Team 61. *EER4189 Business Project Proposal & Software Requirements Specification*. §§3.1 and 6.2, pp. 16–18 and 29.
- Team 61. *Project Progress Presentation: Speaker Notes and Guide*. Slides 4, 6, and 9, and the demo narration.
- BillFlow [system specification and workflows](../AGENTS.md).
- Related automated checks include [onboarding](../tests/electron/onboarding.spec.ts), [desktop workflows](../tests/electron/desktop.spec.ts), [invoice and task synchronization](../electron/test/direct-workflow-loop.test.ts), [contractor payouts and financial totals](../electron/test/outsourcing_and_analytics.test.ts), and [Smart Capture extraction](../electron/test/ai-entity-parser.test.ts). Record the results of the manual run in the table above.
