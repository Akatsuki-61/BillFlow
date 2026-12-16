# BillFlow Codebase Reduction Progress & Final Report

> **Branch:** `main`
> **Status:** Complete — Phases 1–8 finished and verified.
> **Final Verification:** `npx tsc --noEmit` (0 errors) · `npm run lint` (0 errors, 0 warnings) · `npm test` (60/60 test files, 427/427 tests passing) · `NEXT_TELEMETRY_DISABLED=1 npm run build` (16/16 static routes + 5 Electron entry bundles compiled cleanly).

---

## 1. Progress Metrics (Baseline vs Checkpoint vs Final)

| Area | Baseline (Before) | Phase 1–4 Checkpoint | Final (Phase 5–7) | Total Delta |
| :--- | ---: | ---: | ---: | ---: |
| `src/` TypeScript & TSX (non-test) | 78,193 LOC | 71,508 LOC | **67,820 LOC** | **−10,373 LOC (−13.3%)** |
| `src/` CSS | 8,156 LOC | 7,593 LOC | **6,146 LOC** | **−2,010 LOC (−24.6%)** |
| `electron/` TypeScript (non-test) | 30,706 LOC | 28,589 LOC | **28,589 LOC** | **−2,117 LOC (−6.9%)** |
| **Total Production Code** | **117,055 LOC** | **107,690 LOC** | **102,555 LOC** | **−14,500 LOC (−12.4%)** |
| `src/components/icons/hairline.tsx` raw size | 217,070 bytes | 106,773 bytes | **106,775 bytes** | **−110.3 KB (−50.8%)** |

### Production Build Sizes (Clean Build)
- `out/` static renderer bundle: **4.60 MiB** raw payload (`4,821,142 bytes`, down from `5,211,247 bytes` / **−381.0 KiB / −7.5%**); `out/_next/static/chunks/` = **3.27 MiB** (`3,431,569 bytes`, down from `3,844,354 bytes` / **−403.1 KiB / −10.7%**; JS chunks = `3.01 MiB` with **0** `pdf-lib` chunks).
- `dist-electron/` Electron main/preload/worker bundle: **997.4 KiB** raw payload (`1,021,360 bytes`; `main.js` = `984.84 KB`, `preload.js` = `8.72 KB`, `backup-writer.js` = `2.30 KB`, `recovery-preload.js` = `1.11 KB`, `ocr-worker.js` = `358 B`).
- Packaged Electron `node_modules` exclusions (`electron-builder.yml`): **−41.57 MiB** (`43,586,869 bytes`) of unused browser/legacy runtime assets excluded across default, Windows, and macOS builds.

---

## 2. Completed Work (Phases 1–7)

### Phase 1: Full Codebase & Workflow Audit
- Audited all 283 baseline production files, 61 test files, 21 stylesheets, and 5 Playwright E2E specs across all core workflows:
  - Direct-work loop (Invoice → PDF → WhatsApp/Email → Advance Payment → Kanban Task offer → Deliverable Handoff → Final Settlement → Net Profit)
  - Task-first & batch invoicing + synchronized Kanban hover highlights
  - Subcontractor outsourcing vouchers (`VND-INV-xxxx`) & automated vendor payout ledger entries
  - Multi-profile workspaces, onboarding, PIN/password lock gate, local Calendar sync, Unified Trash, rolling/encrypted backups, local AI Smart Capture / OCR scanners, Quotes/Proposals, Recurring Retainers, and GitHub Releases Updater.

### Phase 2: Electron Main Process, AI, Backup, PDF, Updater & IPC Deduplication (−2,117 LOC)
- **Removed dead type aliases:** Pruned unused types across `src/types/{outsourcing,analytics,dashboard,widgets,workflow}.ts` and 11 unused row aliases in `electron/db/schema.ts`.
- **Shared HTTPS file downloader (`electron/https-download.ts`):** Extracted `streamHttpsFile` and wired it into `electron/updater.ts` (also deduplicating status reset fields, updater paths, integrity checks, and removing dead `setQuitAppForTesting`) and `electron/ai/config.ts` (compacting `ENHANCED_MODEL_ASSETS` via `defineModelAssets`).
- **Shared AI helpers (`electron/ai/shared.ts`):** Extracted `EXPENSE_CATEGORY_PROTOTYPES`, `MONTH_INDEX`, `dotProduct`, `embedCatalogCandidates`, `buildExpenseSummary`, `disposePipelinePromise`, and `createIdleDisposer`; wired across `electron/ai/{semantic-standard,llm-enhanced,ocr,entity-parser,document-parsers}.ts`.
- **Window, menu, notifications & managed files:** Added shared `presentNativeNotification` in `electron/desktop-setup.ts` (used by `electron/digest.ts` and `electron/ipc/recurring.ts`), delegated `publishManagedAttachment` to `atomicWrite` in `electron/managed-files.ts`, and deduplicated window-readiness/bounds/lock helpers in `electron/main.ts` and `electron/menu.ts`.
- **Shared Electron IPC utilities (`electron/ipc/shared.ts`):** Added `chunkArray`, `createSenderTokenStore`, `recordWorkspaceBackupRevision`, `parseClientSnapshot`, `buildClientSnapshot`, `parseBusinessSnapshot`, `toPdfBusinessInfo`, `assertRegularPdfFile`, `writePdfBufferAtomically`, `openOrRevealFile`, `setTableTrash`, and `purgeTableTrash`.
- **Consolidated IPC controllers & removed ~100 redundant `try/catch { throw formatError(...) }` wrappers** (already centralized in `electron/security.ts`): refactored `electron/encrypted-backup.ts`, `electron/backup.ts`, `electron/db/index.ts`, and `electron/ipc/{calendar,catalog,clients,dashboard,expenses,files,invoice-summaries,invoices,profiles,quotes,recurring,settings,statements,trash,vendors,workOrders}.ts` (including replacing 3× 9-branch switch blocks in `trash.ts` with `TRASH_DOMAIN_OPS`).
- **Preload & Validation slimming:** Typed `electron/preload.ts` against `BillFlowAPI` via `ipc()`/`subscribe()` helpers (776 → 306 LOC, −470 LOC) and deduplicated `electron/validation.ts` against `workflow-validation.ts` (639 → 471 LOC, −168 LOC).
- **PDF engine cleanup:** Removed unreachable `generateInvoicePdfBuffer` and unused re-exports in `electron/pdf-generator.ts`; removed dead CSS across `electron/pdf-templates/{executive-wave,scarlet-modern,apex-orange,noir-crimson}.ts`; extracted shared banner/meta/footer primitives in `electron/pdf-fallback.ts`.

### Phase 3: ECharts / EvilCharts Consolidation (−5,900+ LOC)
- **Created `src/components/evilcharts/ui/echarts-cartesian.tsx`:** Shared compound markers (`Grid`, `XAxis`, `YAxis`, `Tooltip`, `Legend`, `Dot`, `ActiveDot`, `Brush`), slot collection, layout/axis/tooltip builders, ECharts lifecycle hook (`useCartesianEChart` with `ResizeObserver`, `MutationObserver`, intro reveal, brush overlay, zrender hover), selection state hook, and `<CartesianChartShell>`.
- **Slimmed UI primitives:** `echarts-dot.tsx` and `echarts-legend.tsx` (removed unused indicator variants and reused `withAlpha`).
- **Rewrote cartesian chart wrappers on top of the shared core:**
  - `src/components/evilcharts/charts/echarts-area-chart.tsx` (2,357 → ~375 LOC)
  - `src/components/evilcharts/charts/echarts-bar-chart.tsx` (2,259 → ~195 LOC)
  - `src/components/evilcharts/charts/echarts-line-chart.tsx` (2,110 → ~215 LOC)
  - Preserved all active visual modes (`gradient`/`dotted`/`lines`/`stripe` fills, `monotone`/`linear`/`step` curves, frosted-glass tooltips, `ping`/`colored-border`/`border` dots, hover highlight & reveal, clickable bars/lines/legend, and brush overlay).

### Phase 4: Dashboard, Analytics, Icons & Shared `src/lib/` Consolidation
- **Dashboard & Analytics cleanup:**
  - Pruned 6 unreachable widget branches in `src/components/dashboard/LedgerWidget.tsx` and 13 dead selectors in `src/components/dashboard/ledger-widgets.css`.
  - Removed 470+ lines of dead rules in `src/components/analytics/analytics.css`.
  - Refactored `src/components/dashboard/WidgetRenderer.tsx` with data-driven `CHART_WIDGET_CARDS`, shared `<AnalyticsCardFooter>`, looped collection breakdown rows, and `useId()` SVG gradient IDs.
  - Extracted `src/components/dashboard/charts/ChartEmptyNotice.tsx` across all 6 chart wrappers.
  - Lifted `DashboardMetricsProvider` in `src/components/analytics/AnalyticsView.tsx` to eliminate the duplicate `calculateFinancials` pass and factored the 3 repeated widget grid sections.
  - Delegated `WidgetContext` toasts to `useToast()`, removing duplicate `<ToastBanner>` mounts in `src/app/page.tsx` and `AnalyticsView.tsx`, merging `moveItemById`, combining localStorage persistence effects, and removing dead context methods and dead layout branches.
- **Icon library bundle reduction (−110.3 KB):**
  - Made `s20`/`s16` optional in `src/components/icons/hairline.tsx` with fallback to `o20`/`o16`, keeping solid glyph data on active-state icons (`Bell`, `Phone`, `Zap`) and preserving all 124+ exported icon components.
- **`DataProvider.tsx` & `src/lib/` consolidation:**
  - Extracted pure `createDataActions(refresh)` outside render in `src/lib/data/DataProvider.tsx` (1,474 → ~690 LOC).
  - Unified 4 duplicate RFC 4180 CSV parsers into `parseCsvMatrix` in `src/lib/csv-export.ts` and deduplicated multi-currency/overdue export builders.
  - Unified Blob downloads into `downloadBlobFile` in `src/lib/utils.ts`.
  - Removed unused exports in `src/lib/{motion,client-balances,currency-conversion,visual-metrics}.ts`.
  - Created `src/lib/use-trash-with-undo.ts`.

### Phase 5: Dead Files & Unused / Duplicate CSS Removal (−1,957 net LOC)
- **Deleted 100% dead files:** `src/components/clients/ClientTrash.tsx`, `src/components/invoices/InvoiceTrash.tsx`, and `src/components/invoices/invoices.css` (and removed dead `import "./invoices.css"` in `InvoicesView.tsx` and duplicate `catalog.css` import in `src/app/catalog/page.tsx`).
- **Pruned verified unused/duplicate CSS** while preserving all dynamic classes (`ui-button--${variant}`, `data-dots--${tone}`, `theme-preview--${t}`, `task-priority-badge--${priority}`, `hairline-*`, and `@keyframes bf-toast-progress`):
  - `src/components/catalog/catalog.css`, `src/components/outsourcing/outsourcing.css`, `src/components/ai/smart-capture.css`
  - `src/app/styles/{icons,metrics,base,registers,surfaces,charts,settings,navigation,controls,typography,dialogs}.css` (extracted shared `--fa-mask` base for `i.fa-solid.*`, moved `@keyframes bf-toast-progress` into `controls.css`, pruned dead selectors)
  - `src/app/theme.css` (−253 LOC: removed shadowed per-accent `--theme-*-purple-*` lines respecting `(0,2,0)` vs `(0,3,0)` specificity, 28 verified unused `@theme inline` tokens, and 5 unused `--ui-*`/`--data-*`/`--accent-*` variables).

### Phase 6: Renderer Views, Duplicate Modals & Shared UI Consolidation (−3,178 net LOC)
1. **Shared option constants (`src/lib/options.ts`):** Extracted `CURRENCY_OPTIONS`, `CURRENCY_CODES`, `INVOICE_TEMPLATE_OPTIONS`, and `INVOICE_TEMPLATE_NAMES` reused across Settings, Invoices, Outsourcing, Clients, Catalog, Expenses, and Profile modals.
2. **Unified Trash + 6s Undo hook (`src/lib/use-trash-with-undo.ts`):** Wired across `InvoicesView`, `QuotesTab`, `RecurringRulesTab`, `OutsourcingView`, `TasksView`, `clients/page.tsx`, `CatalogView`, and `expenses/page.tsx`.
3. **Profile creation & gate unification (`src/components/profiles/ProfileStepFields.tsx`):** Extracted shared `StepPanel`, `ProfileStepFields`, `GUIDED_CREATE_STEPS`, `GuidedProfileDraft`, and `<PinCodeInput>`; slimmed `FirstRunOnboarding.tsx`, `GuidedProfileCreator.tsx`, `ProfileGateModal.tsx` (also removing dead `formSeedCatalog`), and `WorkspaceProfileFields.tsx`.
4. **Invoices, Quotes, Recurring, PDF Templates, Overdue & Bulk Import:**
   - Created `src/components/invoices/InvoiceFormSections.tsx` (`<InvoiceLineItemsEditor>` + `<InvoiceFinancialSummary>`) reused across `InvoicesView.tsx`, `QuotesTab.tsx`, and `RecurringRulesTab.tsx`.
   - Deduplicated all 5 React invoice templates (`src/components/invoices/templates/*.tsx`) via `prepareTemplateModel()` and `src/components/invoices/templates/shared.tsx`; removed unused `clients` and `onOpenPdf` props; simplified `InvoiceDocumentSheet.tsx` with `TEMPLATE_MAP`, `exportAndRevealForShare()`, and `recordShareActivity()`.
   - Slimmed `InvoiceTemplateMiniPreview.tsx` with shared SVG wireframe primitives and `OverdueSummaryDialog.tsx` with `PillToggle`, `ReminderDispatchButtons`, and data-driven cards/tabs/headers.
   - Created `src/components/ui/CsvBulkImportDialog.tsx` shared by `InvoiceBulkImport.tsx` (removing unreachable `!hideTrigger` branch) and `CatalogBulkImport.tsx`.
5. **Outsourcing consolidation (`src/components/outsourcing/outsourcing-shared.tsx`):**
   - Deleted unreachable inline Add Client modal and duplicate inline Edit Vendor modal in `OutsourcingView.tsx`; extended `VendorProfileDialog.tsx` to handle both Create and Edit modes.
   - Extracted `<VendorPaymentDetailsCard>`, `<AdvancePaymentSection>` (shared with `PayableForm.tsx`), `summarizeVendorOrdersByCurrency`, and `openWorkOrderWhatsApp`; reused `<SegmentedControl>`, removed redundant `case "devops"`, and deduplicated header tooltip pointer/mouse handlers.
6. **Tasks & Calendar consolidation:**
   - Extracted `<TaskPriorityBadge>`, `<TaskInvoiceChip>`, `<TaskRowActions>`, and shared task/event option arrays in `task-presentation.tsx` and `calendar-presentation.ts` (reused in `EventModal.tsx`, `TasksView.tsx`, and `TaskCalendarView.tsx`).
   - Grouped `TasksView.tsx` draft fields into `NewTaskDraft`, moved KPI aggregations into `stats` `useMemo`, extracted `openEventModal` and `buildLeadAssignee`, and wired `useTrashWithUndo`.
   - Extracted `<CalendarPopover>`, `<CalendarTaskRow>`, `<CalendarEventRow>`, grouped inline edit state, looped Month KPI cards, and reused `<SegmentedControl>` in `TaskCalendarView.tsx`.
7. **Clients, Catalog, Sidebar, Expenses, Settings & TrashView:**
   - Merged Add & Edit Client modals into `<ClientFormModal mode="create" | "edit" />` in `src/app/clients/page.tsx` while preserving `#add-client-*` / `#edit-client-*` E2E selectors.
   - Merged New & Edit Catalog modals into `<CatalogItemModal>` and replaced custom currency formatter with `formatCents` in `src/components/catalog/CatalogView.tsx`.
   - Replaced inline circular profile SVG in `src/components/layout/Sidebar.tsx` with `<ProfileAvatarTile shape="circle" />`, unified alert/inbox rows into `<NotificationItemRow>`, removed 8 unused `mainNavItems` icon imports and duplicate `<MotionConfig>`.
   - Moved `generateExpensesCsv` to `src/lib/csv-export.ts`, reused `downloadBlobFile` for PDF download, data-driven 4 quick presets, and simplified modal receipt staging in `src/app/expenses/page.tsx`.
   - Reused `INVOICE_TEMPLATE_OPTIONS` and unified versioned backup selection/import handlers in `src/app/settings/page.tsx`; deduplicated `fetchTrash` in `src/components/trash/TrashView.tsx`.

### Phase 7: Final Verification & Build Report
- Verified `npx tsc --noEmit` → **0 errors**.
- Verified `npm run lint` → **0 errors, 0 warnings**.
- Verified `npm test` → **59/59 test files, 425/425 tests passing**.
- Verified clean `npm run build` → **16/16 Next.js static routes + 5 Electron bundles built cleanly**.

### Phase 8: Post-Reduction Audit, Bundle Size, Packaged Footprint & RAM Optimization
- **Audit Bug Fixes:**
  - Updated `useTrashWithUndo` (`src/lib/use-trash-with-undo.ts`) to support post-`remove()`/`restore()` thunks for `undoable`, `movedMessage`, and `restoredMessage`, fixing stale pre-`remove()` counts in `TasksView.tsx` `softDeleteTasks`.
  - Fixed `saveTaskTimeSlot` (`src/lib/local-calendar.ts`) to call `window.billflow.events.syncNative(existing, false)` (`pushOnly` mode) so editing a task time slot no longer bypasses the `!isCalendarRunning` guard or force-launches macOS `Calendar.app` via `osascript` JXA.
  - Fixed non-Electron multi-invoice deletion in `InvoicesView.tsx` (`confirmDelete`) to delete all selected targets instead of only `targets[0]`.
  - Added in-flight re-entry guards and disabled buttons on delete confirmation modals in `src/app/expenses/page.tsx` and `src/components/catalog/CatalogView.tsx`.
- **Renderer Bundle Reduction (−403.1 KiB chunks / −10.7%):**
  - Replaced `await import("pdf-lib")` (~419.7 KB chunk; unlisted runtime notice dependency) in `src/app/expenses/page.tsx` with zero-dependency `src/lib/minimal-pdf.ts` (standard Type1 Helvetica/Helvetica-Bold PDF 1.4 writer + `src/lib/test/minimal-pdf.test.ts`).
- **Startup V8 Heap & Route Code-Splitting:**
  - Added `src/components/layout/LazyGlobalOverlays.tsx` (`SmartCaptureDrawerHost`, `UpdateDialogHost`) in `src/app/layout.tsx` so `SmartCaptureDrawer` (1,475 LOC) and `UpdateDialog` (412 LOC) only load on first open (and drop on workspace lock) while preserving `Cmd/Ctrl+Shift+I` and draft state.
  - Dynamically loaded `TaskCalendarView`, `EventModal`, and `SubmitWorkModal` in `TasksView.tsx`; `ImportCompletedTasksModal`, `PaymentInspectionModal`, `WorkspaceActivityPanel`, and `InvoiceBulkImportControl` in `InvoicesView.tsx`; `PayableForm`, `PayoutLedger`, `ReviewDeliverableModal`, and `VendorProfileDialog` in `OutsourcingView.tsx`; and `AiSettingsPanel`, `SignatureEditor`, `WorkspaceActivityPanel`, and `InvoiceTemplateMiniPreview` in `src/app/settings/page.tsx`.
- **Electron Main Process, AI/ONNX, PDF & SQLite RAM Optimization:**
  - Capped ONNX Runtime thread pools (`intraOpNumThreads: 2`, `interOpNumThreads: 1`, `executionMode: "sequential"`) in `electron/ai/transformers-loader.ts`.
  - Reduced OCR (`electron/ai/ocr.ts`) and Standard ONNX (`electron/ai/semantic-standard.ts`) idle disposal timers from 5 min to 90s; disposed Standard ONNX on tier switch (`electron/ipc/ai.ts`) and disposed AI + offscreen PDF pool on workspace lock / window close (`electron/main.ts`).
  - Slimmed offscreen PDF `BrowserWindow` (`spellcheck: false`, `webgl: false`, `enableWebSQL: false`, `v8CacheOptions: "none"`) and shortened `PDF_IDLE_DESTROY_MS` from 30s to 10s (`electron/pdf-generator.ts`).
  - Bounded SQLite `cache_size = -2000` (2 MiB) and invoked `PRAGMA shrink_memory` after migrations & profile switches (`electron/db/index.ts`); short-circuited empty `listClientsWithStats` (`electron/ipc/clients.ts`); slimmed `listAllTrash` (`electron/ipc/trash.ts`) to use compact trashed invoices, direct trashed client projection, and a single `LEFT JOIN` for trashed work orders; projected only lightweight text columns (excluding `photoData` base64 blobs) in `electron/ipc/ai.ts`.
- **Packaged App Footprint (−41.57 MiB in `electron-builder.yml`):**
  - Excluded browser-only `tesseract.js-core/*.wasm.js` (−25.17 MiB), unused non-LSTM `tesseract-core{,-simd,-relaxedsimd}.{js,wasm}` (−10.12 MiB), `tesseract.js/dist/**/*`, unused `@huggingface/transformers/dist/{transformers.js,transformers.min.js,transformers.node.min.*,ort-wasm*}`, and `@types/**/*` across `files`, `win.files`, and `mac.files` while keeping `sharp`, all 3 SIMD tiers of LSTM OCR WASM, and `THIRD_PARTY_NOTICES.txt` intact.
- **Additional Clean LOC Deduplications:**
  - Extracted `ExportOptionCard` (`src/components/ui/Workspace.tsx`), `InvoiceDeliveryAndNotesSection` (`src/components/invoices/InvoiceFormSections.tsx`), and deduplicated task detail start/end time-slot pickers (`TasksView.tsx`); net production LOC stands at **102,673 LOC** (`−14,382 LOC / −12.3%` from baseline `117,055 LOC`).
- **Verification:** `npx tsc --noEmit` (0 errors), `npm run lint` (0 errors, 0 warnings), `npm test` (**60/60 test files, 427/427 tests passing**), clean `NEXT_TELEMETRY_DISABLED=1 npm run build` (16/16 routes + 5 Electron bundles).

---

## 3. Critical Invariants Preserved

- **Packaging & ASAR Unpack:** `electron/backup-writer.ts`, `atomic-write.ts`, `backup-format.ts`, and `ocr-worker.ts` remain free of `electron`, `./db`, or `./managed-files` imports.
- **Async IPC Handlers:** All IPC handlers asserted with `rejects.toThrow(...)` remain `async`.
- **Playwright E2E Selectors (`tests/electron/*.spec.ts`):** Preserved accessible labels, roles, DOM IDs (`#add-client-*`, `#edit-client-*`), placeholders, titles, and button copy across Onboarding, Invoices, Quotes, Tasks/Calendar, Clients, and Outsourcing.
- **Test Contracts:** Kept `echarts`/`zrender` notices, `WIDGET_CATALOG` entries, `>= 124` exported icons in `hairline.tsx`, `InvoiceLinkPalette.name`, and all exported DB/AI/PDF/CSV/backup test helpers.
- **Privacy & Branch Isolation:** No flagged names introduced; all changes remain strictly on `main` without touching `UI-Rework` or member branches.
