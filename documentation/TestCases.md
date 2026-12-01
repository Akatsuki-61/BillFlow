# BillFlow — Application Test Cases

- **Application:** BillFlow Desktop (`v0.3.1`)
- **Course / Project:** EER4189 / EEY4189 — Software Design in Group (Team 61)
- **Test Scope:** End-to-End Functional, Negative/Validation, Financial Integrity, and Local-First Persistence Verification
- **Target Environments:** macOS (`.dmg` / Electron 44) & Windows (`.exe` / Electron 44)
- **Automated Test Companions:** Vitest unit/integration suite (`npm test`) and Playwright Electron E2E suite (`npm run test:desktop`)

---

## Test Case Summary

| TC ID | Title | Module | Type | SRS Req ID(s) | Automated Reference | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Guided Onboarding, Multi-Profile Creation & PIN Setup | Profiles & Auth | Positive | `REQ-ADM-01` | `electron/test/profiles.test.ts`, `tests/electron/onboarding.spec.ts` | Pending |
| **TC-02** | Profile Unlock Rejection with Incorrect PIN | Profiles & Auth | Negative / Security | `REQ-ADM-01` | `electron/test/profiles.test.ts`, `electron/test/security-integrity.test.ts` | Pending |
| **TC-03** | Client Creation & Malformed Email Validation | Client Directory | Positive & Negative | `REQ-CLI-01`, `REQ-CLI-02` | `electron/test/db.test.ts` | Pending |
| **TC-04** | Itemized Invoice from Service Catalog, Deposit Math & Vector PDF Export | Invoicing & Catalog | Positive | `REQ-CAT-02`, `REQ-INV-01`, `REQ-INV-02`, `REQ-INV-03`, `REQ-PDF-01` | `electron/test/catalog-integration.test.ts`, `electron/test/invoice-pdf-ipc.test.ts` | Pending |
| **TC-05** | Referential Integrity Guard — Prevent Deleting a Client with Linked Invoices | Data Integrity | Negative | `REQ-ADM-01`, `REQ-CLI-01` | `electron/test/deletion-fk-integrity.test.ts` | Pending |
| **TC-06** | Record 50% Advance Payment & Auto-Create Kanban Tasks (5-Second Prompt) | Direct-Work Loop | Integration | `REQ-INV-03`, `REQ-TSK-01`, `REQ-TSK-03` | `electron/test/workflow.test.ts`, `electron/test/direct-workflow-loop.test.ts` | Pending |
| **TC-07** | Move Kanban Deliverable to `Done` & Trigger Client Submission Handoff | Tasks & Delivery | Integration | `REQ-TSK-03`, `REQ-SUB-01` | `electron/test/workflow.test.ts` | Pending |
| **TC-08** | Task-First Workflow — Batch Invoice Completed Kanban Tasks & Card Linking | Tasks & Invoicing | Integration | `REQ-INV-02`, `REQ-TSK-03` | `electron/test/task-to-invoice-workflow.test.ts` | Pending |
| **TC-09** | Subcontractor Outsourcing Voucher (`VND-INV-xxxx`), Payout Ledger & True Net Profit | Outsourcing, Expenses & Analytics | Integration / Calculation | `REQ-OUT-01`, `REQ-OUT-02`, `REQ-OUT-06`, `REQ-EXP-01`, `REQ-ANA-04` | `electron/test/outsourcing_and_analytics.test.ts`, `electron/test/expenses.test.ts` | Pending |
| **TC-10** | Offline Smart Capture Extraction & Local SQLite Persistence Across App Restart | Local AI & Persistence | Integration / Non-Functional | `REQ-ADM-01` | `electron/test/ai-entity-parser.test.ts`, `electron/test/ai-ipc.test.ts`, `tests/electron/desktop.spec.ts` | Pending |

---

## Detailed Test Cases

### TC-01: Guided Onboarding, Multi-Profile Creation & PIN Setup
- **Module:** Profiles & Onboarding
- **Test Type:** Positive (Happy Path)
- **Priority:** High
- **SRS Requirement(s):** `REQ-ADM-01`
- **Preconditions:** Fresh installation or profile picker screen with fewer than 5 existing profiles.
- **Test Data:**
  - Profile Name: `Chethaka Lakshitha`
  - Role Preset: `Software Engineering`
  - Default Currency: `LKR`
  - PIN: `2468` (Hint: `Even digits`)
- **Test Steps:**
  1. Launch the BillFlow desktop application.
  2. Click **Add Profile** on the profile picker screen.
  3. Complete the guided onboarding prompts with the test name, billing details, role preset (`Software Engineering`), and default currency (`LKR`).
  4. Enable PIN protection, set PIN to `2468`, enter the recovery hint, and complete profile review.
  5. Confirm the workspace opens on the Dashboard and open the **Catalog** view.
- **Expected Result:**
  - The new profile is persisted to the local SQLite database (`billflow.db`) and appears in the profile switcher.
  - The active workspace uses `LKR` as default currency and is pre-populated with Software Engineering starter catalog items.
  - Locking or switching profiles requires authentication for this profile.
- **Actual Result:** _To be filled during execution_
- **Status:** `[ ] Pass` / `[ ] Fail` / `[ ] Blocked`
- **Notes / Bug ID:**

---

### TC-02: Profile Unlock Rejection with Incorrect PIN
- **Module:** Profiles & Security
- **Test Type:** Negative / Security
- **Priority:** High
- **SRS Requirement(s):** `REQ-ADM-01`
- **Preconditions:** A PIN-protected profile exists from `TC-01` (PIN: `2468`) and the workspace is locked / on the profile picker screen.
- **Test Data:**
  - Incorrect PINs: `0000`, `1234`
  - Valid PIN: `2468`
- **Test Steps:**
  1. Lock the active profile or switch to the profile selection screen.
  2. Select the `Chethaka Lakshitha` profile.
  3. Enter incorrect PIN `0000` and submit.
  4. Observe error feedback and verify workspace data remains inaccessible.
  5. Enter valid PIN `2468` and submit.
- **Expected Result:**
  - Entering `0000` is rejected with a clear authentication error message; the user is **not** admitted into the dashboard or financial records.
  - Entering `2468` unlocks the profile cleanly and restores the workspace state.
- **Actual Result:** _To be filled during execution_
- **Status:** `[ ] Pass` / `[ ] Fail` / `[ ] Blocked`
- **Notes / Bug ID:**

---

### TC-03: Client Creation & Malformed Email Validation
- **Module:** Client Directory
- **Test Type:** Positive & Negative (Validation)
- **Priority:** High
- **SRS Requirement(s):** `REQ-CLI-01`, `REQ-CLI-02`
- **Preconditions:** User is logged into an active workspace profile.
- **Test Data:**
  - Invalid Email Input: `not-an-email`
  - Valid Client Record:
    - Name: `Ceylon Tech Ventures`
    - Email: `billing@ceylontech.lk`
    - WhatsApp / Phone: `+94771234567`
    - Currency: `LKR`
    - Delivery URL: `https://drive.google.com/drive/folders/example-deliverables`
- **Test Steps:**
  1. Navigate to the **Clients** page and click **New Client**.
  2. Enter `Ceylon Tech Ventures` and invalid email `not-an-email`, then attempt to save.
  3. Verify the form rejects the malformed email address.
  4. Replace the email with `billing@ceylontech.lk`, enter the phone number, currency (`LKR`), and delivery URL, then click **Save**.
  5. Search for `Ceylon Tech Ventures` in the client list.
- **Expected Result:**
  - Step 2 is blocked by RFC email validation with an inline validation message; no malformed record is inserted into SQLite.
  - Step 4 saves the client successfully and displays the client profile with its currency and saved Google Drive delivery link.
- **Actual Result:** _To be filled during execution_
- **Status:** `[ ] Pass` / `[ ] Fail` / `[ ] Blocked`
- **Notes / Bug ID:**

---

### TC-04: Itemized Invoice from Service Catalog, Deposit Math & Vector PDF Export
- **Module:** Service Catalog, Invoicing & PDF Engine
- **Test Type:** Positive (Core Workflow)
- **Priority:** Critical
- **SRS Requirement(s):** `REQ-CAT-02`, `REQ-INV-01`, `REQ-INV-02`, `REQ-INV-03`, `REQ-PDF-01`
- **Preconditions:** Client `Ceylon Tech Ventures` (`LKR`) exists; Service Catalog contains rate cards; invoice PDF export directory is configured in **Settings**.
- **Test Data:**
  - Client: `Ceylon Tech Ventures`
  - Line Item 1 (from Catalog): `Business Website Development` — Qty `1`, Rate `80,000 LKR`
  - Line Item 2 (from Catalog): `AI Consulting & Automation Plan` — Qty `1`, Rate `20,000 LKR`
  - Upfront Deposit: `50%`
  - Payment Terms: `Net 7 Days`
- **Test Steps:**
  1. Navigate to **Invoices** and click **New Invoice**.
  2. Select client `Ceylon Tech Ventures`.
  3. Insert both line items using the Service Catalog picker and set their quantities/rates.
  4. Set upfront deposit to `50%` and payment terms to `Net 7 Days`.
  5. Click **Create Invoice & Export PDF**.
  6. Open the exported PDF from the configured export folder.
- **Expected Result:**
  - A collision-free sequential invoice number is assigned (e.g., `INV-2026-001`).
  - Subtotal / Total equals `100,000 LKR`, Required Advance equals `50,000 LKR`, Remaining Balance equals `100,000 LKR` (unpaid), and status is `UNPAID`.
  - A local vector PDF is generated offline via `pdf-lib` and saved to the configured folder containing the business details, client info, itemized rows, and accurate totals.
- **Actual Result:** _To be filled during execution_
- **Status:** `[ ] Pass` / `[ ] Fail` / `[ ] Blocked`
- **Notes / Bug ID:**

---

### TC-05: Referential Integrity Guard — Prevent Deleting a Client with Linked Invoices
- **Module:** Client Directory & Database Integrity
- **Test Type:** Negative (Data Integrity)
- **Priority:** High
- **SRS Requirement(s):** `REQ-ADM-01`, `REQ-CLI-01`
- **Preconditions:** Client `Ceylon Tech Ventures` is linked to at least one invoice created in `TC-04`.
- **Test Data:**
  - Target Client: `Ceylon Tech Ventures` (linked to `INV-2026-001`)
- **Test Steps:**
  1. Navigate to the **Clients** page.
  2. Locate `Ceylon Tech Ventures`.
  3. Click **Delete** on the client record and confirm the confirmation dialog.
  4. Observe the application feedback and refresh/re-open the Clients and Invoices views.
- **Expected Result:**
  - Deletion is blocked by the backend IPC integrity check (`CLIENT_HAS_INVOICES`) with a message stating `"Cannot delete client. This client is linked to 1 invoice."`
  - Both the client record and the linked invoice remain intact with zero orphaned foreign keys.
- **Actual Result:** _To be filled during execution_
- **Status:** `[ ] Pass` / `[ ] Fail` / `[ ] Blocked`
- **Notes / Bug ID:**

---

### TC-06: Record 50% Advance Payment & Auto-Create Kanban Tasks (5-Second Prompt)
- **Module:** Payment Ledger & Invoice-to-Kanban Sync
- **Test Type:** Integration
- **Priority:** Critical
- **SRS Requirement(s):** `REQ-INV-03`, `REQ-TSK-01`, `REQ-TSK-03`
- **Preconditions:** Invoice `INV-2026-001` (`100,000 LKR`, 50% deposit required) exists in `UNPAID` status.
- **Test Data:**
  - Payment Amount: `50,000 LKR`
  - Payment Type: `Advance Payment`
  - Receipt Attachment: Sample `.png` or `.pdf` bank transfer slip
- **Test Steps:**
  1. Open invoice `INV-2026-001` in **Invoices** and click **Record Payment**.
  2. Enter `50,000 LKR`, attach a sample bank slip file, and submit **Record Payment**.
  3. Observe the invoice status update and the **Advance Tracking Prompt** (5-second countdown).
  4. Click **Yes** on the prompt to convert the invoice deliverables into Kanban tasks.
  5. Navigate to the **Tasks** Kanban board.
- **Expected Result:**
  - Invoice status updates from `UNPAID` to `ADVANCE_PAID`, paid amount becomes `50,000 LKR`, remaining balance becomes `50,000 LKR`, and the receipt file is stored locally under `userData/receipts`.
  - Two Kanban cards (`Business Website Development` and `AI Consulting & Automation Plan`) are automatically created in the **To Do** column with linked invoice reference chips (`INV-2026-001`).
  - Hovering over one card simultaneously highlights the other card sharing `INV-2026-001`.
- **Actual Result:** _To be filled during execution_
- **Status:** `[ ] Pass` / `[ ] Fail` / `[ ] Blocked`
- **Notes / Bug ID:**

---

### TC-07: Move Kanban Deliverable to `Done` & Trigger Client Submission Handoff
- **Module:** Tasks Kanban & Deliverable Submission
- **Test Type:** Integration
- **Priority:** High
- **SRS Requirement(s):** `REQ-TSK-03`, `REQ-SUB-01`
- **Preconditions:** Task `Business Website Development` linked to `Ceylon Tech Ventures` (with saved Google Drive delivery URL) exists on the Kanban board.
- **Test Data:**
  - Task: `Business Website Development`
  - Column Transitions: `To Do` -> `In Progress` -> `Under Review` -> `Done`
- **Test Steps:**
  1. Navigate to the **Tasks** Kanban board.
  2. Move `Business Website Development` sequentially across `In Progress` and `Under Review`.
  3. Drag or move the task into the **Done** column.
  4. Inspect the **Submit Work** modal that opens automatically.
  5. Verify the resolved client delivery link and mark the deliverable as submitted.
- **Expected Result:**
  - Each column move persists immediately in SQLite.
  - Moving the card to **Done** opens the **Submit Work** modal pre-filled with the client's saved delivery URL (`https://drive.google.com/...`).
  - Completing the handoff updates the task's delivery status without errors.
- **Actual Result:** _To be filled during execution_
- **Status:** `[ ] Pass` / `[ ] Fail` / `[ ] Blocked`
- **Notes / Bug ID:**

---

### TC-08: Task-First Workflow — Batch Invoice Completed Kanban Tasks & Card Linking
- **Module:** Tasks Kanban & Invoicing
- **Test Type:** Integration
- **Priority:** High
- **SRS Requirement(s):** `REQ-INV-02`, `REQ-TSK-03`
- **Preconditions:** User is logged in; client `Ceylon Tech Ventures` exists.
- **Test Data:**
  - Standalone Task 1: `SEO Performance Audit` (Client: `Ceylon Tech Ventures`, Rate: `15,000 LKR`)
  - Standalone Task 2: `SSL & Domain Migration` (Client: `Ceylon Tech Ventures`, Rate: `10,000 LKR`)
- **Test Steps:**
  1. On the **Tasks** board, create two standalone tasks (not yet linked to any invoice) for `Ceylon Tech Ventures` and move both to the **Done** column.
  2. In the **Done** column, click **Batch Invoice** (or navigate to **Invoices** -> **Import Completed Tasks**), select both completed tasks, and proceed to invoice creation.
  3. Set unit rates (`15,000 LKR` and `10,000 LKR`) and save the new invoice.
  4. Return to the **Tasks** board and attempt to open **Import Completed Tasks** again for `Ceylon Tech Ventures`.
- **Expected Result:**
  - A new sequential invoice (e.g., `INV-2026-002`) is created for `25,000 LKR` with both deliverables as line items.
  - Both Kanban cards now display the linked `INV-2026-002` invoice chip and share synchronized hover highlighting.
  - Neither task appears again as an unbilled completed task (preventing duplicate billing).
- **Actual Result:** _To be filled during execution_
- **Status:** `[ ] Pass` / `[ ] Fail` / `[ ] Blocked`
- **Notes / Bug ID:**

---

### TC-09: Subcontractor Outsourcing Voucher (`VND-INV-xxxx`), Payout Ledger & True Net Profit
- **Module:** Outsourcing, Expenses & Financial Analytics
- **Test Type:** Integration & Mathematical Verification
- **Priority:** Critical
- **SRS Requirement(s):** `REQ-OUT-01`, `REQ-OUT-02`, `REQ-OUT-06`, `REQ-EXP-01`, `REQ-ANA-04`
- **Preconditions:** Invoice `INV-2026-001` (`100,000 LKR`) is settled as `PAID` (or has recorded revenue); task `AI Consulting & Automation Plan` exists on the Kanban board.
- **Test Data:**
  - Subcontractor Vendor: `Nimal Perera` (WhatsApp: `+94719876543`)
  - Agreed Vendor Payout Fee: `12,000 LKR`
  - Operational Expense (OPEX): `Hosting & API Credits` — Category `Software / Hosting`, Amount `8,000 LKR`
- **Test Steps:**
  1. Open task `AI Consulting & Automation Plan` on the Kanban board and click **Outsource task**.
  2. Select/create vendor `Nimal Perera`, enter payout fee `12,000 LKR`, set a deadline, and create the work order.
  3. Verify a payable voucher code (`VND-INV-xxxx`) is generated and test the WhatsApp dispatch preview/link.
  4. Mark the outsourced work order as `Done`, then mark the payout status as `Paid`.
  5. Navigate to **Expenses** and log an OPEX entry of `8,000 LKR` (`Hosting & API Credits`).
  6. Navigate to **Analytics** / **Dashboard** and inspect Gross Revenue, OPEX, Vendor Payouts, and Net Profit.
- **Expected Result:**
  - Marking the vendor voucher `Paid` automatically records a `Vendor Payout` expense of `12,000 LKR` without creating duplicate entries.
  - Net Profit matches the exact formula:
    $$\text{Net Profit} = \text{Gross Revenue} - (\text{OPEX} + \text{Vendor Payouts})$$
  - For example, with `100,000 LKR` revenue, `8,000 LKR` OPEX, and `12,000 LKR` vendor payout, True Net Profit equals **`80,000 LKR`**.
- **Actual Result:** _To be filled during execution_
- **Status:** `[ ] Pass` / `[ ] Fail` / `[ ] Blocked`
- **Notes / Bug ID:**

---

### TC-10: Offline Smart Capture Extraction & Local SQLite Persistence Across App Restart
- **Module:** Local AI Smart Capture & Local-First Storage
- **Test Type:** Integration & Non-Functional (Offline / Persistence)
- **Priority:** High
- **SRS Requirement(s):** `REQ-ADM-01`
- **Preconditions:** Active profile with at least one client (`Ceylon Tech Ventures`) and previously created invoices/tasks/expenses; network access may be disabled (Wi-Fi off) to verify 100% offline operation.
- **Test Data:**
  - Sample pasted message in Smart Capture:
    > `"Hi Chethaka, from Ceylon Tech Ventures — please send an invoice for the Landing Page Redesign (45,000 LKR) due next Friday. Upload files to https://drive.google.com/drive/folders/example-deliverables"`
- **Test Steps:**
  1. Disconnect from the internet (optional offline verification) and press `Cmd+Shift+I` (macOS) or `Ctrl+Shift+I` (Windows) — or click the **Smart Capture** icon in the top bar.
  2. Paste the sample client message and run extraction using the bundled Standard Offline AI tier.
  3. Review extracted fields (matched client, deliverable title, amount/currency, due date, delivery URL, recommended route to **New Invoice**) and hand off to the New Invoice dialog.
  4. Quit BillFlow completely (`Cmd+Q` / `Alt+F4`) and relaunch the desktop app.
  5. Unlock the profile and verify previously saved clients, invoices, Kanban tasks, vendor vouchers, and expenses.
- **Expected Result:**
  - Smart Capture parses the message locally on-device with zero external API requests, matches `Ceylon Tech Ventures`, extracts `45,000 LKR` and the delivery URL, and pre-fills the target modal accurately.
  - After full application restart, 100% of records created across `TC-01` through `TC-09` persist intact in the local SQLite database with unchanged totals and statuses.
- **Actual Result:** _To be filled during execution_
- **Status:** `[ ] Pass` / `[ ] Fail` / `[ ] Blocked`
- **Notes / Bug ID:**

---

## Execution Sign-Off & Defect Log

Use this section while running the 10 test cases above to track any UI bugs or functional regressions before and after fixes.

### Defect / UI Bug Tracker

| Bug ID | Linked TC | Screen / Component | Description of Issue | Severity | Fix Status | Retest Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `BUG-01` | _e.g., TC-04_ | _Component / View_ | _Describe observed UI or functional issue_ | _Low / Med / High_ | _Open / Fixed_ | _Pending / Pass_ |

### QA Sign-Off
- **Executed By:** ___________________________
- **Execution Date:** ________________________
- **Build Version:** `BillFlow v0.3.1`
- **Automated Verification Commands:**
  - Unit & Integration Suite: `npm test`
  - Electron E2E Suite: `npm run test:desktop`
  - TypeScript Type Check: `npx tsc --noEmit`
