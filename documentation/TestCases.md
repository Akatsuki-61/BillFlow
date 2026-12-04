# BillFlow quality assurance test cases

**EER4189 Software Design in Group · Team 61**

**Document revision** 1.3 · 4 December 2026

## Test objective

Verify that Chethaka Lakshitha can manage website development and software consulting alongside his day job. The cases cover separate workspaces, billing before and after delivery, contractor payments, and month-end reconciliation. All client, vendor, credential, and transaction data below are fictional.

## Test environment and execution

- Use a disposable BillFlow test installation with two free profile slots and no existing records in the test profiles. Record the exact release, channel, build, OS, tester, and date for each run. Repeat the run on each platform for which results will be reported.
- Use **D** for the date of execution and **P** for the last calendar day of the preceding month. Run the financial steps on the same local calendar day. Record D and P in the run details. Leave the default invoice terms at Net 7.
- Prepare two local PDF or PNG fixtures. Put `DEMO-ADV-01`, D, and `LKR 50,000.00` on `advance-slip`. Put `Cloud Hosting`, D, and `LKR 3,200.00` on `hosting-receipt`. Use a temporary invoice export folder and perform handoffs inside BillFlow with the supplied test links.
- Run the cases in ID order. The prerequisites identify the records each case needs. For a standalone run or retest, recreate those records in a clean test workspace with the same inputs. Keep shared records until their dependent cases are complete. After saving the evidence, reset the disposable workspace and clear its temporary exports.
- For each executed step, record the observed message, state, count, or amount in **Actual result** and assign its **Result**. Use the same case and step IDs on screenshots, exported files, and defect reports. Record one overall result per case in the execution record.

| Result | Apply when |
| --- | --- |
| Pass | Every required outcome was observed. A deliberate invalid input passes when BillFlow rejects it as specified. |
| Fail | An observed result differs from an expected result. Record the difference and link a defect ID. |
| On Hold | A missing prerequisite or environment issue blocks a case before a verdict can be reached. Record the blocker. |
| Not Executed | The case is planned and execution has yet to start. |
| Not Applicable | The case falls outside the scope of that build or platform. Record the reason. |

## Test case index and requirement references

Use the IDs in Design Documentation, the updated requirements traceability matrix, and the Test Results section. The UI group focuses on visible controls and workflows. The Functional group focuses on business rules, data isolation, and persistence. Severity indicates the expected impact if the feature fails.

| Test case ID | Feature description | Test case type | Severity | Requirement reference |
| --- | --- | --- | --- | --- |
| [TC-01](#tc-01) | Separate web development and consulting workspaces | Functional · access and isolation | High | `REQ-ADM-02` for currency. Project specification, Workflow D, for profile isolation and access. |
| [TC-02](#tc-02) | Validate the client form and enter reusable web development rates | UI · input validation | Medium | `REQ-CLI-01`, `REQ-CAT-01` |
| [TC-03](#tc-03) | Issue an itemized website invoice with a 50% deposit and export its PDF | Functional · calculation and export | High | `REQ-CAT-02`, `REQ-INV-01`, `REQ-INV-02`, `REQ-INV-03`, `REQ-INV-04`, `REQ-PDF-01`, `REQ-PDF-02`, `REQ-PDF-03` |
| [TC-04](#tc-04) | Reject an overpayment and record a deposit that creates linked tasks | Functional · boundary and state transition | High | `REQ-INV-03`, `REQ-INV-07`, `REQ-TSK-01`, `REQ-TSK-05` |
| [TC-05](#tc-05) | Outsource a deliverable and settle the work order in two payouts | Functional · payout and balance | High | `REQ-OUT-01`, `REQ-OUT-02`, `REQ-OUT-04`, `REQ-OUT-05`, `REQ-OUT-06` |
| [TC-06](#tc-06) | Hand over the website through Kanban and record the final payment | UI · workflow and state transition | High | `REQ-TSK-03`, `REQ-TSK-04`, `REQ-SUB-01`, `REQ-SUB-03`, `REQ-INV-07` |
| [TC-07](#tc-07) | Bill completed consulting tasks on one USD invoice | Functional · batch billing | High | `REQ-INV-01`, `REQ-TSK-05`. Project specification, Workflow B, for task-first billing. |
| [TC-08](#tc-08) | Record expenses with a receipt and check the month boundary | Functional · period grouping | High | `REQ-EXP-01` |
| [TC-09](#tc-09) | Reconcile monthly revenue, costs, and profit | Functional · financial reconciliation | High | `REQ-ANA-01`, `REQ-ANA-02`, `REQ-ANA-03` |
| [TC-10](#tc-10) | Capture a follow-up job offline and verify saved data after restart | Functional · offline operation and persistence | Medium | Project specification, §§1, 3, and 5, for local AI and storage. |
| [TC-11](#tc-11) | Create a formal proposal, export PDF, approve, and convert to invoice | Functional · proposals and conversion | High | Project specification §1; `REQ-INV-01`, `REQ-PDF-01` |
| [TC-12](#tc-12) | Configure a monthly recurring retainer, generate on demand, and pause | Functional · recurring billing | High | Project specification §1; `REQ-INV-01` |
| [TC-13](#tc-13) | Apply discount and tax, then correct and reverse a partial payment | Functional · tax, discount, and payment audit | High | `REQ-INV-02`, `REQ-INV-03`, `REQ-INV-07` |
| [TC-14](#tc-14) | Move an unpaid invoice to Trash, verify exclusion, and restore it | Functional · soft delete and recovery | Medium | `REQ-INV-01`, `REQ-ANA-01` |
| [TC-15](#tc-15) | Detect a past-due invoice, export overdue CSV, and settle in full | Functional · overdue tracking and settlement | High | `REQ-ANA-04`, `REQ-INV-07` |
| [TC-16](#tc-16) | Export a consolidated Client Account Statement PDF and verify balances | Functional · client statement export | Medium | `REQ-CLI-01`, `REQ-PDF-01` |
| [TC-17](#tc-17) | View the December calendar schedule and create, edit, and delete an event | UI · scheduling and calendar controls | Medium | Project specification §1 (Local Calendar Integration) |
| [TC-18](#tc-18) | Route offline Smart Capture extraction directly to Kanban To Do tasks | Functional · AI capture to Kanban tasks | Medium | Project specification §§1, 3 (Local AI Suite) |
| [TC-19](#tc-19) | Switch workspace Light/Dark theme and verify Executive Wave PDF template | UI · theming and document branding | Medium | Project specification §§4, 5 (Milestone 6 PDF templates & theme) |
| [TC-20](#tc-20) | Validate backup passphrase rules, create `.bfbackup`, verify preflight, and export CSV | Functional · encrypted backup and CSV export | High | Project specification §5 (Safe Persistence & Backups) |

**Traceability note.** The IDs identify requirements exercised, including partial checks, and come from §3.1 of the proposal SRS. The current desktop workflow offers task creation after the advance, uses four board stages, records delivery and payment state separately, and records contractor payouts in a separate ledger. The proposal describes an invoice-save task prompt, three stages, a parent invoice submission status, and payout posting to OPEX. TC-05 checks the delivery deadline on the work order and the financial details on its voucher. Appendix B assigns profit calculation to `REQ-ANA-04`. The detailed requirement in §3.1.12 assigns profit to `REQ-ANA-03` and overdue invoice tracking to `REQ-ANA-04`. Carry these discrepancies into the SRS review.

## Test case specifications

### TC-01

**Feature description.** Separate web development and consulting workspaces. Verify profile-specific currencies, data isolation, and password checks.

**Prerequisites.** BillFlow is installed and the profile picker has at least two free slots.

**Input data.** `Web Design & Development` with LKR and no password. `Software Consulting` with USD and password `ConsultDemo27`. Incorrect password `ConsultDemo28`. Consulting client `Harbor Systems`, `billing@harbor.example.com`, USD.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | From the picker, select **Add Profile**, complete onboarding for Web Design & Development, skip optional integrations, and open **Invoices → New Invoice** without a client selected. Close the form. | The web workspace opens and the invoice form defaults to LKR. Closing the form creates no invoice. | | |
| 2 | Select **Switch Profile → Add Profile**. Set up Software Consulting with USD and enable a password. Unlock it, check the new invoice currency before choosing a client, and close the form. Add Harbor Systems in **Clients**. | The Consulting invoice form defaults to USD. Its client list has one Harbor Systems record. | | |
| 3 | Return to Web Design & Development. Search for Harbor Systems in **Clients**. | The web profile opens and its client search returns no match. | | |
| 4 | Select Software Consulting and submit the incorrect password. | BillFlow displays an unlock error and keeps the Consulting workspace closed. | | |
| 5 | Submit the correct password and open **Clients**. | Consulting unlocks and the Harbor Systems record is available. | | |

**Postcondition and evidence.** Keep both profiles and Harbor Systems for later cases. Capture the unlock error and client search results without showing the password.

### TC-02

**Feature description.** Validate the client form and add the two catalog services a café requests for its website.

**Prerequisites.** The Web Design & Development profile from TC-01 is active. The café and services do not yet exist in this profile.

**Input data.** Client `Palm Grove Café`, contact `Maya Silva`, LKR, and delivery folder `https://drive.google.com/drive/folders/billflow-qa-palm-grove`. Malformed email `billing@` and valid test email `billing@palmgrove.example.com`. Catalog rates `Café Website Build` at LKR 80,000 and `Booking Form Integration` at LKR 20,000, both per project.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Open **Clients → Add Client**. Fill the fields with the café details and malformed email, then choose **Save Client**. | The email field is flagged and the form remains open. The café is not saved. | | |
| 2 | Correct the email and save. Find and reopen the café in the client list. | Exactly one café record appears. The saved contact, email, currency, and delivery link match the input. | | |
| 3 | In **Catalog → New Item**, create each service with its stated price and the **/ Project** pricing unit. Reopen both items. | Both catalog entries show the specified prices, LKR currency, and pricing unit. | | |

**Postcondition and evidence.** Keep the café and both rates for TC-03. Capture the validation message, saved client, and two rates.

### TC-03

**Feature description.** Issue an itemized website invoice with a 50% deposit and verify the local PDF.

**Prerequisites.** The café and both catalog rates from TC-02 exist in the web profile. A temporary local PDF export folder is configured.

**Input data.** Quantity 1 for each rate, issue date D, Net 7, 50% advance, zero tax and discount, café delivery link, and internal note `QA internal estimate`.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Open **Invoices → New Invoice**, select the café, and insert both services from the catalog. Set the quantities, advance, delivery link, and note. Review the totals and dates. | BillFlow displays LKR 80,000 and LKR 20,000 for the two lines, LKR 100,000 total, LKR 50,000 advance, and LKR 50,000 due after the advance. The due date is D + 7. | | |
| 2 | Choose **Create Invoice & Export PDF**. Note the assigned code and open the saved invoice. | One invoice is saved in LKR with issue date D and status **Unpaid**. LKR 0 has been received and LKR 100,000 remains outstanding. | | |
| 3 | When export finishes, locate and open the PDF in the configured folder. Select invoice text and inspect the document. | The PDF contains selectable text, the assigned code, client details, dates, both line items, the LKR 100,000 total, and the LKR 50,000 advance. The internal note and private delivery link are absent. | | |
| 4 | Attempt to delete the café from **Clients**. Reopen the client and invoice lists after the warning. | BillFlow reports the linked invoice and rejects the deletion. The café and original invoice are still present. | | |

**Postcondition and evidence.** Record the website invoice code for TC-04 through TC-06. Keep the PDF and capture the invoice status and deletion warning.

### TC-04

**Feature description.** Reject a payment above the outstanding balance, then record the agreed deposit and generate the delivery tasks.

**Prerequisites.** The invoice from TC-03 is unpaid with LKR 100,000 outstanding and no linked tasks or payments. The local `advance-slip` fixture is ready.

**Input data.** Rejected payment LKR 100,000.01. Valid deposit LKR 50,000 dated D with reference `DEMO-ADV-01` and attachment `advance-slip`.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Open **Record Payment**, enter LKR 100,000.01, and try to confirm. Check the balance and payment history after the rejection. | BillFlow rejects the amount above the balance. LKR 100,000 remains outstanding and there are zero payment records. | | |
| 2 | Record LKR 50,000 with the specified date, reference, and attachment. | BillFlow records the deposit and displays **Create tasks for this invoice?**. | | |
| 3 | Choose **Create Tasks** and open **Tasks**. | Exactly two new cards appear in **To Do**, one for each invoice line. Both display the code from TC-03. | | |
| 4 | Reopen the invoice and open the slip from its payment details. | The invoice is **Advance Paid**. One payment for LKR 50,000 has the correct reference, LKR 50,000 is outstanding, and the attached slip opens. | | |

**Postcondition and evidence.** Keep the advance and two linked tasks. Capture the rejected amount, payment details, and both task cards.

### TC-05

**Feature description.** Outsource the café booking form and verify the partial and settled payout balances.

**Prerequisites.** The `Booking Form Integration` task from TC-04 is linked to the website invoice and has no existing work order.

**Input data.** Vendor `Riverline Software QA`, service `Booking form development`, fee LKR 12,000, delivery deadline D + 3, and payouts of LKR 5,000 and LKR 7,000 dated D.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Choose **Outsource Task** on the booking form card. Check the task and scope, add or select the vendor, set LKR 12,000 and D + 3, then choose **Save Work Order**. | One work order is linked to the booking form task. Its vendor, scope, and deadline match the input. LKR 12,000 remains payable. | | |
| 2 | Open the work order in **Outsourcing** and choose **Download PDF Voucher**. Inspect the file. | The voucher shows a payable reference, the vendor, the scope, the agreed fee of LKR 12,000, and LKR 12,000 outstanding. | | |
| 3 | Open **Review**, choose **Completed**, uncheck **Update original task in Kanban board after review**, and select **Save Review**. | The work order is complete with LKR 12,000 still payable. The booking form task remains available for client handoff in TC-06. | | |
| 4 | In **Payouts & receipts**, record an installment of LKR 5,000 dated D. | The ledger shows one payout of LKR 5,000 and an outstanding balance of LKR 7,000. | | |
| 5 | Record a second payout of LKR 7,000 dated D. Reopen the work order. | The order is paid in full with zero outstanding. Exactly two active payouts total LKR 12,000. | | |

**Postcondition and evidence.** Keep the settled work order for reconciliation. Save the voucher and capture the intermediate balance and final payout ledger.

### TC-06

**Feature description.** Hand over the website through the Kanban board and record the café’s final transfer.

**Prerequisites.** Both tasks from TC-04 are ready for handoff. The contractor work order from TC-05 is settled and the website invoice still has LKR 50,000 outstanding.

**Input data.** Café delivery folder from TC-02, handover note `Website and booking form reviewed`, final payment LKR 50,000 dated D, reference `DEMO-FINAL-01`.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Move the website card from **To Do** to **In Progress**, then to **Under Review**. | The card appears in the selected column after each move and retains its invoice code. | | |
| 2 | Drag the website card to **Done**. | The submission dialog opens and displays the café’s saved delivery link. | | |
| 3 | Enter the handover note and choose **Submit Work & Mark Done**. Perform the handoff for the booking form card and reopen **Tasks**. | Both cards are in **Done** and retain the invoice code. The handover information is saved and LKR 50,000 remains outstanding on the invoice. | | |
| 4 | Open **Record Payment** on the invoice, choose **Fill Full Balance**, enter the specified date and reference, and confirm. Reopen the payment details. | The invoice is **Paid** with LKR 100,000 received and LKR 0 outstanding. The two LKR 50,000 payments have distinct references. The deposit slip remains attached to the first payment. | | |

**Postcondition and evidence.** Keep the settled invoice and completed cards. Capture the handoff dialog, completed cards, and both payment records.

### TC-07

**Feature description.** Bill two completed consulting tasks to an overseas client and verify that they cannot be billed again.

**Prerequisites.** The Software Consulting profile is active and contains Harbor Systems from TC-01. Neither consulting task exists yet.

**Input data.** `API Architecture Review` at USD 180 and `Deployment Advisory Session` at USD 120. Quantity 1 per line. Zero tax, discount, and advance.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Use **Tasks → New Task** to create both cards for Harbor Systems. Move them to **Done** and complete any in-app handoff. | Both cards appear in **Done** with no invoice reference and are selectable for batch invoicing. | | |
| 2 | Choose **Batch Invoice** in **Done**. Select both cards and choose **Create Invoice (2)**. Set the stated rates, turn off the advance, and save. | One unpaid USD 300 invoice contains exactly the two consulting line items. Both cards display the new invoice code. | | |
| 3 | Start a new invoice and check **Import Completed Tasks** for the two cards. Cancel the form. Switch to the web profile and search for the Consulting invoice by code. | Neither task is available for a second import. The Web Design & Development profile contains no matching invoice. | | |

**Postcondition and evidence.** Keep the Consulting invoice unpaid. Capture its code, linked cards, and the completed-task import list or empty state.

### TC-08

**Feature description.** Record monthly operating expenses, retain a supporting receipt, and check which month receives the previous month’s last-day expense.

**Prerequisites.** The web profile has no operating expense entries. The local `hosting-receipt` fixture is ready. The booking form payouts from TC-05 are available in Outsourcing for comparison.

| Input data | Category | Date | Amount | Attachment |
| --- | --- | --- | --- | --- |
| Cloud Hosting | Hosting | D | LKR 3,200 | `hosting-receipt` |
| Developer Tools | Software | D | LKR 4,800 | |
| Backup Storage | Hosting | P | LKR 2,500 | |

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | In **Expenses → Log Expense**, save Cloud Hosting using the inputs above. Open the attachment from the saved expense. | The expense shows the correct merchant, date, category, and amount. The receipt opens and shows LKR 3,200. | | |
| 2 | Save Developer Tools and Backup Storage with their stated dates and categories. Reopen the expense list. | Three operating expenses are listed. Their LKR amounts total 10,500 across both months. | | |
| 3 | Inspect the two bars in **Monthly Spending**. Compare with the entries in the Expenses and Outsourcing ledgers. | The current month shows LKR 8,000. The previous month shows LKR 2,500. The two contractor payouts appear in Outsourcing and contribute zero to **Monthly Spending**. | | |

**Postcondition and evidence.** Keep all three expenses for TC-09. Capture the expenses, the open receipt, and the monthly values.

### TC-09

**Feature description.** Reconcile the web workspace’s billed revenue, collections, contractor costs, and operating costs.

**Prerequisites.** TC-03 through TC-08 have supplied one paid website invoice, one settled contractor work order, and three operating expenses in the web profile. The Consulting invoice is in its own workspace. The Overview layout shows **Gross invoiced**, **Collected**, **Outstanding**, **Profit after costs** or **Net Profit**, and **Cash flow**.

**Input data.** LKR 100,000 billed and collected, LKR 12,000 contractor fee and payouts, LKR 8,000 in operating expenses on D, and LKR 2,500 in operating expenses on P. Start in the web profile.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | In **Overview**, set **Reporting period** to **Monthly**. Compare the invoice and payment history with the figures shown. | Gross invoiced is LKR 100,000, collections are LKR 100,000, and outstanding is LKR 0. The USD 300 Consulting invoice contributes zero. | | |
| 2 | Calculate `100,000 − 12,000 − 8,000` and compare with the profit widget. Select the current month in **Cash flow** and view its expenses. | Profit is **LKR 80,000**. Current-month cash costs are **LKR 20,000**. The LKR 12,000 contractor cost contributes once to each calculation. | | |
| 3 | Set **Reporting period** to **All Time** and compare profit with `100,000 − 12,000 − 10,500`. | Gross invoiced remains LKR 100,000. Profit is **LKR 77,500**, LKR 2,500 below the monthly figure because the expense on P is included. | | |

**Postcondition and evidence.** The underlying ledgers retain the same records. Capture the monthly and all-time figures and save the independent calculations.

### TC-10

**Feature description.** Prepare a follow-up invoice with Smart Capture while offline and verify the saved workspace after restarting BillFlow.

**Prerequisites.** Complete TC-09 before adding this invoice so it cannot affect its totals. The web profile is active, **Standard Offline AI** is selected, and the test machine can be disconnected temporarily.

**Input data.** Replace `[due date]` with D + 14 written as a calendar date, for example `December 16, 2026` when D is 2 December 2026. Use this message, zero advance, tax, and discount.

> From Maya Silva, Palm Grove Café (billing@palmgrove.example.com). Please send us an invoice for the following work, due by [due date].
>
> 1. Seasonal menu page redesign - LKR 18,000
>
> Delivery folder https://drive.google.com/drive/folders/billflow-qa-palm-grove

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Disconnect the test machine from the internet. Open **Smart Capture**, paste the message, and choose **Extract**. | Extraction completes offline. BillFlow identifies the café, one deliverable, the LKR 18,000 amount, and the supplied due date. It suggests creating an invoice. | | |
| 2 | Choose **Create invoice** in Smart Capture and inspect the prefilled values. Turn off the advance and save the invoice. Record the new code. | The form contains the extracted client, item, LKR amount, and date. One new unpaid invoice is saved for LKR 18,000. | | |
| 3 | Quit BillFlow fully and reopen it while still offline. Inspect the new invoice, original website invoice, linked cards, and hosting receipt. | The LKR 18,000 invoice retains its code and due date. The original LKR 100,000 invoice remains paid, both linked cards remain in **Done**, and the hosting receipt opens. | | |

**Postcondition and evidence.** Restore the test machine’s connection. Capture the offline extraction, reopened invoice, and selected persistence checks before resetting the test workspace.

### TC-11

**Feature description.** Create a formal Proposal/Quote for Palm Grove Café, export its PDF, approve it, and convert it into an unpaid invoice.

**Prerequisites.** Web Design & Development profile is active and contains Palm Grove Café. Home/Overview baseline `Billed Invoices` is recorded.

**Input data.** Client `Palm Grove Café`, Title `SEO Audit & Analytics Proposal`, Item `SEO Audit & Analytics Setup` (`LKR 25,000`, qty 1), Valid Until `D + 14`, Deposit `0%`.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Open **Invoices → Proposals & Quotes → New Proposal**, select `Palm Grove Café`, enter the proposal details and save. Check **Overview** `Billed Invoices`. | Proposal is created with a `QT-` code and `Draft` status; **Overview** `Billed Invoices` does not increase while still a quote. | | |
| 2 | Export/Open the Proposal PDF and inspect its selectable text. | PDF contains selectable text with the `QT-` code, client details, line item, and `LKR 25,000`, with private delivery URL absent. | | |
| 3 | Change quote status to **Approved** and click **Convert to Invoice → Convert Now** (`Unpaid`). | A new unpaid `LKR 25,000` invoice appears in **Invoices** and the quote becomes **Converted**. | | |

**Postcondition and evidence.** Keep the converted invoice for downstream ledger checks. Capture the created proposal, exported PDF, and converted invoice.

### TC-12

**Feature description.** Create a monthly recurring retainer rule, generate an invoice on demand, and pause the rule.

**Prerequisites.** Web Design & Development profile is active with Palm Grove Café.

**Input data.** Rule title `Monthly Café Website Retainer`, Client `Palm Grove Café`, Cadence `Monthly`, Next Run Date `D`, Due Within `7` days, Item `Hosting & Security Retainer` (`LKR 15,000`), Auto Status `Unpaid (Issued)`.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Open **Invoices → Recurring Retainers → Add Recurring Rule**, enter the inputs, and click **Create Schedule**. | Rule is saved as **Active** with `Monthly` cadence and `Next run: D`. | | |
| 2 | Click **Generate Now** on the rule, inspect **Invoices**, and return to **Recurring Retainers**. | Generates an unpaid `LKR 15,000` invoice for `Palm Grove Café` and advances `Next run` by 1 month. | | |
| 3 | Click **Pause rule** on the recurring rule. | Rule status updates to **Paused**. | | |

**Postcondition and evidence.** Keep the generated invoice and paused rule. Capture the active rule and paused state after generation.

### TC-13

**Feature description.** Create an invoice with fixed discount and percentage tax, record a partial payment, correct it, and reverse it while preserving audit history.

**Prerequisites.** Web Design & Development profile is active with Palm Grove Café.

**Input data.** Item `Performance Optimization` (`LKR 40,000`, qty 1), `Discount (LKR)` `4,000`, `Tax Rate (%)` `15`, 50% advance unchecked. Partial payment `LKR 20,000` dated `D` (`DEMO-CORR-01`). Correction `LKR 15,000`, reason `Bank fee adjusted deposit`. Reversal reason `Duplicate test entry`.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Open **Invoices → New Invoice**, enter the line item, discount, and tax, uncheck 50% advance, verify totals, and save. | Subtotal `40,000`, Discount `-4,000`, Tax (15% of `36,000`) `+5,400`, Final Total `41,400`; saved as **Unpaid**. | | |
| 2 | Record partial payment of `LKR 20,000` (`DEMO-CORR-01`, `D`). | Payment recorded; remaining balance drops by `LKR 20,000`. | | |
| 3 | Open **Payments & Receipts**, click **Correct payment**, set `15,000` and reason `Bank fee adjusted deposit`, and save. | Active payment updates to `LKR 15,000`; original `LKR 20,000` remains in history marked **Corrected**. | | |
| 4 | Click **Reverse payment** on the `15,000` entry with reason `Duplicate test entry` and confirm. | Paid amount returns to `LKR 0`, full `LKR 41,400` balance is restored, status returns to **Unpaid**, and audit history stays visible. | | |

**Postcondition and evidence.** Keep the unpaid invoice and audit trail. Capture the tax/discount totals, corrected payment, and reversed audit history.

### TC-14

**Feature description.** Move an unpaid invoice to Invoice Trash, verify exclusion from active register and Overview totals, and restore it.

**Prerequisites.** Unpaid `INV-2026-002` (`LKR 18,000`, Palm Grove Café) exists in active **Invoices**.

**Input data.** `INV-2026-002` (`LKR 18,000`).

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Record **Home / Overview** `Billed Invoices` and `Outstanding` totals. | Baseline totals recorded. | | |
| 2 | In **Invoices**, choose **Actions → Move to Trash** on `INV-2026-002` and confirm. Check **Invoices** and **Overview**. | `INV-2026-002` is removed from active **Invoices** and **Overview** `Billed Invoices` / `Outstanding` drop by `LKR 18,000`. | | |
| 3 | Open **Invoices → Trash** and click **Restore** on `INV-2026-002`. | Trash lists `INV-2026-002` with today's trash date; **Restore** removes it from Trash. | | |
| 4 | Close Trash and inspect active **Invoices**. | `INV-2026-002` (`LKR 18,000`, **Unpaid**) is restored in active **Invoices**. | | |

**Postcondition and evidence.** Keep `INV-2026-002` restored. Capture Trash dialog, reduced Overview, and restored invoice list.

### TC-15

**Feature description.** Flag a past-due invoice, inspect it in the Overdue Summary & Export Engine, export CSV, and clear overdue status via full payment.

**Prerequisites.** Web Design & Development profile is active with Palm Grove Café.

**Input data.** Item `Emergency SSL Renewal` (`LKR 10,000`, qty 1), past-due Due Date (`2026-11-10`, 23 days before `D`), advance unchecked. Settlement `LKR 10,000`, date `D`, ref `DEMO-OVERDUE-01`.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Create the invoice and set its Due Date to `2026-11-10` (past due). | Invoice is saved with `Nov 10, 2026` due date. | | |
| 2 | Open **Invoice Tools → Overdue summary and CSV**. | Overdue Summary shows `1 past due`, `Rs. 10,000.00` overdue balance, and `23 days` delinquency. | | |
| 3 | Click **Export CSV (.csv)** and inspect the exported CSV file. | CSV exports containing the invoice code, `23` days overdue, and `10000.00` balance. | | |
| 4 | Close dialog and record full payment (**Fill Full Balance**, `DEMO-OVERDUE-01`). | Invoice updates to **Paid** (`100 % paid`). | | |

**Postcondition and evidence.** Keep the settled invoice. Capture the Overdue Summary dialog, CSV export, and Paid status.

### TC-16

**Feature description.** Export a consolidated Client Account Statement PDF for Palm Grove Café and verify selectable ledger totals.

**Prerequisites.** Palm Grove Café has invoices and payments recorded in Web Design & Development.

**Input data.** Client `Palm Grove Café`.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Open **Clients**, click **Ledger** on `Palm Grove Café`, and click **Export Statement PDF**. | Statement PDF exports cleanly without error. | | |
| 2 | Extract selectable text and visually inspect the exported PDF. | PDF includes `Palm Grove Café`, all 6 invoices, accurate invoiced/paid/outstanding totals, active payment references, and zero private URL leaks. | | |

**Postcondition and evidence.** Save the exported statement PDF and screenshot.

### TC-17

**Feature description.** Inspect the December 2026 schedule in Calendar and create, edit, and delete a local calendar event.

**Prerequisites.** Web Design & Development profile is active on **Tasks → Calendar**.

**Input data.** Event `Palm Grove Launch Review`, Date `2026-12-03`, `10:00 AM` to `11:00 AM`. Edited title `Palm Grove Launch Review (Final)`.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Open **Tasks → Calendar** and verify `December 2026` grid and workbench render cleanly. | Calendar grid and Calendar Tasks & Events workbench render without layout issues. | | |
| 2 | Click **Schedule Event**, enter `Palm Grove Launch Review`, and click **Create Event**. | Event appears in calendar grid and Events list (`Events 1`). | | |
| 3 | Click **Edit calendar event**, rename to `Palm Grove Launch Review (Final)`, and click **Update Event**. | Updated event title appears in calendar grid and Events list. | | |
| 4 | Click **Delete calendar event** on `Palm Grove Launch Review (Final)`. | Event is removed and counter returns to `Events 0`. | | |

**Postcondition and evidence.** Calendar retains `Events 0`. Capture created, edited, and deleted states.

### TC-18

**Feature description.** Extract client action items offline with Smart Capture and route them directly to Kanban To Do cards without creating an invoice.

**Prerequisites.** Web Design & Development profile is active with Standard Offline AI selected.

**Input data.** `From Maya Silva, Palm Grove Café. Please tackle these two tasks for our website this week: 1. Compress hero banner photos for mobile speed. 2. Add WhatsApp chat widget to contact page.`

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Open **Smart Capture**, paste the message, and click **Extract**. | Offline extraction identifies `Palm Grove Café` and both deliverables. | | |
| 2 | Select **Tasks** destination (removing any extra catalog suggestion) and click **Add 2 tasks**. | Both cards appear in **Tasks → To Do** for `Palm Grove Café`; invoice count does not change. | | |

**Postcondition and evidence.** Keep both new To Do cards. Capture Smart Capture extraction and updated To Do board.

### TC-19

**Feature description.** Toggle workspace Light/Dark theme and switch Invoice PDF Template in Settings, then verify the new template on an exported PDF.

**Prerequisites.** Web Design & Development profile is active; `INV-2026-001` exists.

**Input data.** Theme `System` -> `Light` -> `System`; Template `Geometric Teal` -> `Executive Wave` -> `Geometric Teal`.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Open **Settings → Appearance**, switch theme to **Light**, and inspect **Settings** and **Invoices**. | UI switches cleanly to Light mode with legible contrast. | | |
| 2 | Open **Settings → Invoice preferences**, select **Executive Wave**, open **View invoice design INV-2026-001**, click **Save as PDF**, and inspect the PDF. | Exported PDF renders the **Executive Wave** layout cleanly with `Maya Silva`, accurate totals, and no private URL leakage. | | |
| 3 | Restore **System** theme and **Geometric Teal** default template. | Original preferences restored cleanly. | | |

**Postcondition and evidence.** Capture Light mode screenshots and the Executive Wave PDF.

### TC-20

**Feature description.** Validate passphrase rules in Encrypted Backup, create a `.bfbackup` archive, run preflight decryption with wrong and right passphrases, and export workspace CSV.

**Prerequisites.** Web Design & Development profile is active with workspace records.

**Input data.** Mismatched passphrases `BillFlowQA2026!` / `BillFlowQA2026?`, valid passphrase `BillFlowQA2026!`, wrong preflight passphrase `WrongPass2026!`.

| Step | Test description | Expected result | Actual result | Result |
| --- | --- | --- | --- | --- |
| 1 | Open **Settings → Backup & data → Save Encrypted Backup (.bfbackup)**, test mismatched passphrases, and click **Choose Location & Save**. | Rejects mismatch and keeps dialog open without creating a file. | | |
| 2 | Enter matching `BillFlowQA2026!`, save `.bfbackup`, and inspect file header bytes. | Creates non-empty encrypted `.bfbackup` archive (`BILLFLOW-BACKUP-3`, not plaintext SQLite/JSON). | | |
| 3 | Click **Restore Encrypted Backup (.bfbackup)**, select the archive, test `WrongPass2026!` then `BillFlowQA2026!` via **Decrypt & Verify**, and click **Cancel**. | Wrong passphrase rejected; right passphrase displays verified client/invoice/receipt counts; **Cancel** preserves live workspace. | | |
| 4 | Click **Export Workspace CSV** and save the CSV file. | Exports non-empty workspace CSV with current records. | | |

**Postcondition and evidence.** Workspace remains intact. Capture passphrase validation, verified preflight dialog, `.bfbackup` archive, and exported CSV.

## Test results record

### Revision and execution details

| Field | Entry |
| --- | --- |
| Revision history | Initial test cases on `main` at `df80f82`. Revision 1.1 applies the university sample format. Revision 1.2 adds TC-11 through TC-20 (`3 December 2026`). Revision 1.3 records the 20/20 Pass verification run on `4 December 2026` after resolving `BUG-005` and `OBS-001` through `OBS-003`. |
| Prepared for | Team 61 |
| Reviewed by / date | Team 61 / 2026-12-04 |
| Run ID / tested by | Run-20261204 / Team 61 (assisted by Antigravity and Codex) |
| Run date D / prior-month date P | D = 2026-12-02 / 2026-12-03 / 2026-12-04; P = 2026-11-30 |
| Release / channel / build or commit | BillFlow 0.4.0, `main` @ `e8ee589` (initial `2afd984`, retest `fe4c780`, final fix/retest `e8ee589`) |
| OS version / architecture | macOS 27.2.1, Apple Silicon (`arm64`) |
| Test workspace / evidence location | Isolated packaged test profiles; local evidence archive `Test Cases/Test Case 1` through `Test Case 20` |

### Test execution summary

The figures below reflect the verified manual QA execution across `TC-01` through `TC-20` on `main` (`e8ee589`, 4 December 2026). All five defects (`BUG-001` through `BUG-005`) and all three minor UX observations (`OBS-001` through `OBS-003`) are resolved and verified.

| Functional group | Pass | Fail | On Hold | Not Executed | Not Applicable | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| UI | 4 | 0 | 0 | 0 | 0 | 4 |
| Functional | 16 | 0 | 0 | 0 | 0 | 16 |
| **Total** | **20** | **0** | **0** | **0** | **0** | **20** |

| Test case ID | Test result | Actual result summary / evidence | Comments or blocker | Defect ID |
| --- | --- | --- | --- | --- |
| TC-01 | Pass | Profiles `Web Design & Development` (LKR) and `Software Consulting` (USD) isolated; clean unlock error (`retest-06-incorrect-password-clean.png`); empty Clients search bar returns no match (`retest-obs001-empty-clients-search.png`). | Verified clean error & empty-state search bar on `e8ee589`. | `BUG-001` (Verified), `OBS-001` (Resolved) |
| TC-02 | Pass | `billing@` flagged inline (`retest-01-malformed-email-inline.png`); `Palm Grove Café` & 2 catalog rates saved; Edit modal exposes Billing Currency (`retest-obs002-edit-client-currency.png`). | Currency update tested `LKR -> USD -> LKR` on `e8ee589`. | `BUG-001` / `BUG-002` (Verified), `OBS-002` (Resolved) |
| TC-03 | Pass | `INV-2026-001` (`Rs. 100,000`, Net 7 `2026-12-10`); `retest-INV-2026-001.pdf` includes `Maya Silva` & omits internal note/`deliveryUrl`; delete blocked with clean toast (`retest-04-delete-client-clean.png`). | All 4 steps verified on `fe4c780`. | `BUG-001`, `BUG-003`, `BUG-004` (Verified) |
| TC-04 | Pass | `100,000.01` rejected cleanly (`retest-01-overpayment-clean.png`); `DEMO-ADV-01` `Rs. 50,000` recorded; 2 linked tasks created in **To Do**. | Payment & slip persistence verified. | `BUG-001` (Verified) |
| TC-05 | Pass | Work order & PDF voucher (`retest-VOUCHER.pdf`, `VND-INV-B943E691`, `Rs. 12,000`) settled via `Rs. 5,000` + `Rs. 7,000` payouts (`retest-01-outsourcing-settled.png`). | Standalone vendor payout ledger verified. | |
| TC-06 | Pass | Both cards moved through `Under Review` to `Done (2)` (`SubmitWorkModal`); final `DEMO-FINAL-01` (`Rs. 50,000`) settled invoice to `Paid`. | Retaining advance slip attachment verified. | |
| TC-07 | Pass | `Software Consulting` batch-invoiced 2 Done tasks (`TC-2026-001`, `$300.00`, `Unpaid`, Net 7) (`retest-01-consulting-usd-net7.png`); isolated from Web profile. | Double-billing prevented cleanly. | `BUG-003` (Verified) |
| TC-08 | Pass | Logged `Cloud Hosting` (`Rs. 3,200`, receipt opens), `Developer Tools` (`Rs. 4,800`), `Backup Storage` (`Rs. 2,500`, `2026-11-30`); Nov `2.5K` / Dec `8K`. | Contractor payouts excluded from OPEX bars. | |
| TC-09 | Pass | Overview reconciled Monthly profit `Rs. 80K` / costs `Rs. 20K` and All Time profit `Rs. 77.5K` / costs `Rs. 22.5K` (`retest-01-overview-monthly.png`, `retest-02-overview-all-time.png`). | Net profit math verified to the cent. | |
| TC-10 | Pass | Offline `Smart Capture` extracted `INV-2026-002` (`Rs. 18,000`); clean quit via `QuitConfirmDialog` & relaunch preserved all invoices, Done cards, and receipts. | Bundled `tesseract.js` + MiniLM verified offline. | |
| TC-11 | Pass | `QT-2026-001` (`Rs. 25,000`) excluded from Overview `Rs. 118K`; retest `retest-TC11-proposal.pdf` clean with zero `deliveryUrl` leak (`retest-01-proposal-created.png`); converted to `INV-2026-003` (`retest-02-proposal-converted-invoice.png`). | Step 2 fixed in `e940976`, hardened in `e8ee589`, retested Pass on packaged build. | `BUG-005` (`DEF-TC11-01`, Verified) |
| TC-12 | Pass | `Monthly Café Website Retainer` issued `INV-2026-004` (`Rs. 15,000`), advanced Next run to `Jan 3, 2027`, paused cleanly. | Verified on `fe4c780`. | |
| TC-13 | Pass | `INV-2026-005` (`40,000 - 4,000 + 15% tax = Rs. 41,400`); partial `20k -> 15k -> 0` reversal restored `Unpaid` with audit trail. | Payment correction & reversal history preserved. | |
| TC-14 | Pass | `INV-2026-002` moved to Trash dropped Overview `199.4K -> 181.4K`; restored cleanly back to active register. | Verified on `fe4c780`. | |
| TC-15 | Pass | `INV-2026-006` (`Due 2026-11-10`) flagged 23 days overdue in Summary, exported `TC15-overdue-report.csv`, settled via `DEMO-OVERDUE-01`. | Aging & settlement verified. | |
| TC-16 | Pass | Client Statement PDF exported (`retest-TC16-palm-grove-statement.pdf`); selectable totals verified and `Currency` column header renders on one line. | Statement column wrap resolved in `e940976` and verified on `e8ee589`. | `OBS-003` (Resolved) |
| TC-17 | Pass | December 2026 Calendar grid CRUD created, edited, and deleted `Palm Grove Launch Review (Final)` returning to `Events 0`. | Verified on `fe4c780`. | |
| TC-18 | Pass | Offline `Smart Capture` extracted `Palm Grove Café` + 2 tasks and routed directly to `To Do` without changing invoice count. | Verified on `fe4c780`. | |
| TC-19 | Pass | Theme switched `System -> Light -> System`; `Executive Wave` PDF exported with `Maya Silva` and zero private URL leakage. | Verified on `fe4c780`. | |
| TC-20 | Pass | Mismatched passphrases rejected; `76,648`-byte `BILLFLOW-BACKUP-3` created; wrong/right preflight verified; 84-line CSV exported. | Verified on `fe4c780`. | |

For each defect, record its ID, case and step, build and OS, steps to reproduce, expected and actual results, and evidence. Record severity as the functional impact and priority as the urgency of the fix. Link the retest to its run.

**Final report use.** The current OULMS guidance lists test cases under the two-page **Design Documentation** section and provides one page for **Test Results**. Use the test-case IDs and coverage in the design section. Populate the results summary and supporting evidence from the manual run for the results section.

## References

- OUSL EER4189. *Milestone 6 Final Report Submission*, current OULMS screenshots of report structure and submission guidance.
- OUSL course samples. `PrisTrack_QualityAssuranceTestcaseDocument.xls` and `PrisTrack_QualityAssuranceTestResultsDocument.xls`. Revision and Execution History and the UI and Functional tabs.
- OUSL workshop. *Software Testing and Test Case Writing*, 00:32:52–00:35:43 (test design techniques), 00:44:08–00:51:55 (case fields), and 01:07:56–01:24:33 (repeatability, peer review, and defects).
- OUSL session. *EEY4189 Session on Design Document Diagrams*, 00:00:06–00:03:29 (sample documents and status values) and 01:25:17–01:25:47 (case design and execution evidence).
- Team 61. *EER4189 Business Project Proposal & Software Requirements Specification*. §§3.1 and 6.2, pp. 16–18 and 29.
- BillFlow [project specification and workflows](../AGENTS.md). Related automated checks cover [onboarding](../tests/electron/onboarding.spec.ts), [desktop workflows](../tests/electron/desktop.spec.ts), [QA regressions and proposal export](../tests/electron/qa-regressions.spec.ts), [invoice and task synchronization](../electron/test/direct-workflow-loop.test.ts), [contractor payouts and financial totals](../electron/test/outsourcing_and_analytics.test.ts), and [Smart Capture extraction](../electron/test/ai-entity-parser.test.ts).
