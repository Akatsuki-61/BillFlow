# BillFlow Codebase Reduction Progress & Remaining Plan

> **Branch:** `main`
> **Checkpoint Status:** Safe, green stopping point after Phases 1–4.
> **Verification at Checkpoint:** `npx tsc --noEmit` (0 errors) · `npm run lint` (0 errors, 0 warnings) · `npm test` (59/59 test files, 425/425 tests passing).

---

## 1. Progress Metrics (Baseline vs Current Checkpoint)

| Area | Baseline (Before) | Current Checkpoint | Delta |
| :--- | ---: | ---: | ---: |
| `src/` TypeScript & TSX (non-test) | 78,193 LOC | 71,508 LOC | **−6,685 LOC** |
| `src/` CSS | 8,156 LOC | 7,593 LOC | **−563 LOC** |
| `electron/` TypeScript (non-test) | 30,706 LOC | 28,589 LOC | **−2,117 LOC** |
| **Total Production Code** | **117,055 LOC** | **107,690 LOC** | **−9,365 LOC (−8.0%)** |
| `src/components/icons/hairline.tsx` raw size | 217,070 bytes | 106,773 bytes | **−110.3 KB (−50.8%)** |

*(Baseline production build sizes before Phase 5–6: `out/` = 5.6 MB, `dist-electron/` = 1.0 MB. Re-measure after final phase.)*

---

## 2. What Has Been Done (Phases 1–4)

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
  - Pruned 6 unreachable widget branches in `src/components/dashboard/LedgerWidget.tsx` (only `cash-flow` and `collected-revenue` route here) and 13 dead selectors in `src/components/dashboard/ledger-widgets.css`.
  - Removed 470+ lines of dead rules in `src/components/analytics/analytics.css` while preserving active layout, Revenue-vs-Expenses SVG, customize title, and Cashflow Forecast styles.
  - Refactored `src/components/dashboard/WidgetRenderer.tsx` with data-driven `CHART_WIDGET_CARDS`, shared `<AnalyticsCardFooter>`, looped collection breakdown rows, and `useId()` SVG gradient IDs.
  - Extracted `src/components/dashboard/charts/ChartEmptyNotice.tsx` across all 6 chart wrappers.
  - Lifted `DashboardMetricsProvider` in `src/components/analytics/AnalyticsView.tsx` to eliminate the duplicate `calculateFinancials` pass and factored the 3 repeated widget grid sections.
  - Delegated `WidgetContext` toasts to `useToast()`, removing duplicate `<ToastBanner>` mounts in `src/app/page.tsx` and `AnalyticsView.tsx`, merging `moveItemById`, combining localStorage persistence effects, and removing dead context methods and dead layout branches in `src/app/page.tsx`.
- **Icon library bundle reduction (−110.3 KB):**
  - Made `s20`/`s16` optional in `src/components/icons/hairline.tsx` with fallback to `o20`/`o16`, keeping solid glyph data on the only icons that use solid/active states (`Bell`, `Phone`, `Zap`) and preserving all 124+ exported icon components and 16px/20px optical outline glyphs.
- **`DataProvider.tsx` & `src/lib/` consolidation:**
  - Extracted pure `createDataActions(refresh)` outside render in `src/lib/data/DataProvider.tsx` (1,474 → ~690 LOC), removing per-render function allocations, `latestActions`/`actionsRef`/`stableActions` boilerplate, and duplicated context hooks via `useRequiredContext`.
  - Unified 4 duplicate RFC 4180 CSV parsers into `parseCsvMatrix` in `src/lib/csv-export.ts` (reused by `src/lib/catalog-import.ts` and `src/lib/invoice-csv-import.ts`, keeping `parseRfc4180Csv` and `parseCatalogCsv` contracts intact) and deduplicated multi-currency/overdue export builders in `csv-export.ts`.
  - Unified Blob downloads into `downloadBlobFile` in `src/lib/utils.ts` (reused by `csv-export.ts` and `local-calendar.ts`).
  - Removed unused exports in `src/lib/{motion,client-balances,currency-conversion,visual-metrics}.ts`.
  - Created `src/lib/use-trash-with-undo.ts` ready to replace copy-pasted trash + 6s undo toast blocks across workspace views in Phase 6.

---

## 3. What Remains To Be Done (Phases 5–6)

### Phase 5: Delete Dead Files & Prune Remaining Unused / Duplicate CSS (~1,900+ LOC est.)
1. **Delete 100% dead files:**
   - `src/components/clients/ClientTrash.tsx` (256 LOC — superseded by Unified Trash)
   - `src/components/invoices/InvoiceTrash.tsx` (254 LOC — superseded by Unified Trash)
   - `src/components/invoices/invoices.css` (197 LOC — all 17 classes unreferenced; remove `import "./invoices.css"` in `src/components/invoices/InvoicesView.tsx`)
2. **Prune verified dead/duplicate CSS** *(always preserve dynamic classes such as `ui-button--${variant}`, `data-dots--${tone}`, `theme-preview--${t}`, `task-priority-badge--${priority}`, `hairline-*`, and `@keyframes bf-toast-progress` used by `.zentra-toast-progress`)*:
   - `src/components/catalog/catalog.css`: remove unused L1–213 (keep L215–229); remove duplicate `import "@/components/catalog/catalog.css"` from `src/app/catalog/page.tsx`.
   - `src/components/outsourcing/outsourcing.css`: remove 25 unreferenced classes and fold bottom duplicate overrides (`vendor-directory-header`, `vendor-directory-subtitle`, `vendor-controls-group`) into their primary rules.
   - `src/app/styles/icons.css`: extract shared `--fa-mask` base for `i.fa-solid.*` (eliminating duplicate inline SVG data URIs), remove dead `fa-pen`/`fa-rotate`/`.bf-toast-*` rules while keeping `@keyframes bf-toast-progress` (or moving it to `controls.css`).
   - `src/app/styles/metrics.css`: remove unused `.ui-metric*` and `.pipeline-tooltip` rules (keep `.ui-button--menu`).
   - `src/app/styles/{base,registers,surfaces,charts,settings,navigation,controls,typography,dialogs}.css`: prune dead `lucide-*` selectors, unused `.font-editorial-serif`/`.font-serif-heading`/`.mask-reveal-down`/`.icon-hover-*`/`.overview-period-picker`/`.zentra-circle-btn--elevated`/`.dashboard-insight`/`.pipeline-bar-active`/`.profile-accent-ring`/`.pipeline-tooltip*`/`.app-dialog-banner`/`.no-scrollbar`/dead toast reduced-motion selectors.
   - `src/components/ai/smart-capture.css`: remove 4 unreferenced classes (`smart-capture-settings-link`, `smart-capture-meta-card`, `smart-capture-meta-chips`, `smart-capture-source-pill--message`) and redundant dark-mode identical overrides.
   - `src/app/theme.css`: remove shadowed per-accent `--theme-*-purple-*` lines overridden by `:root[data-accent]` at L1005–1046 (~90 LOC), and audit unused `@theme inline` tokens / `--ui-*` properties carefully against all Tailwind utility usages.

### Phase 6: Consolidate Renderer Views, Duplicate Modals & Shared UI (~5,000–6,000 LOC est.)
1. **Shared option constants (`src/lib/options.ts`):**
   - Extract `CURRENCY_OPTIONS` and `INVOICE_TEMPLATE_OPTIONS` to replace repeated hardcoded currency `<option>` lists and duplicate `TEMPLATES` arrays across `settings/page.tsx` and `InvoiceDocumentSheet.tsx`.
2. **Wire `src/lib/use-trash-with-undo.ts`:**
   - Replace the 10+ copy-pasted 35-line soft-delete + 6-second Undo toast blocks across `InvoicesView`, `QuotesTab`, `RecurringRulesTab`, `TasksView`, `OutsourcingView`, `clients/page.tsx`, `expenses/page.tsx`, and `CatalogView`.
3. **Profile creation & gate unification (~750–850 LOC):**
   - Extract shared `ProfileStepFields` (name/role/avatar+accent+emblem/currency/security/review) and `<PinCodeInput>` shared by `src/components/profiles/FirstRunOnboarding.tsx`, `GuidedProfileCreator.tsx`, and `ProfileGateModal.tsx`; remove dead `formSeedCatalog` state in `ProfileGateModal.tsx`.
4. **Invoices, Quotes, Recurring, PDF Templates & Overdue Dialog (~1,700–2,000 LOC):**
   - Extract shared `<InvoiceLineItemsEditor>` + `<InvoiceFinancialSummary>` reused by `InvoicesView.tsx` (Add & Edit modals), `QuotesTab.tsx`, and `RecurringRulesTab.tsx`.
   - Consolidate `InvoicesView.tsx` 22 `new*` states into an `InvoiceDraft` object; remove dead `"all"` export branch, dead `importTaskQuantities`, dead `onOpenPdf` prop; simplify the export `if/else` chain.
   - Deduplicate the 5 React invoice templates (`src/components/invoices/templates/*.tsx`) via shared `prepareTemplateModel()` and meta/recipient/totals/footer primitives; collapse `NoirCrimsonTemplate.tsx` repeated rows/chevrons; remove unused `clients` prop; use `TEMPLATE_MAP` + `exportAndRevealForShare()` in `InvoiceDocumentSheet.tsx`.
   - Slim `src/components/settings/InvoiceTemplateMiniPreview.tsx` with shared SVG wireframe primitives (~260 LOC).
   - Slim `src/components/invoices/OverdueSummaryDialog.tsx` with `<ExportFormatToggle>`, `<ReminderDispatchButtons>`, and data-driven KPI cards & tabs (~220 LOC).
   - Remove unreachable `!hideTrigger` branch in `InvoiceBulkImport.tsx` and share the CSV bulk-import dialog shell with `CatalogBulkImport.tsx`.
5. **OutsourcingView consolidation (~820 LOC):**
   - Delete unreachable inline Add Client modal in `src/components/outsourcing/OutsourcingView.tsx` (~252 LOC).
   - Extend `VendorProfileDialog.tsx` to support both Create & Edit modes and remove the duplicate inline Edit Vendor modal in `OutsourcingView.tsx` (~200 LOC).
   - Extract `<VendorPaymentDetailsCard>`, `<AdvancePaymentSection>` (shared with `PayableForm.tsx`), `summarizeVendorOrdersByCurrency`, `openWorkOrderWhatsApp`, `WorkOrderDraft` state, reuse `<SegmentedControl>`, remove redundant `case "devops"` and duplicate pointer/mouse handlers.
6. **TasksView & TaskCalendarView consolidation (~560 LOC):**
   - Extract `<TaskPriorityBadge>`, `<TaskInvoiceChip>`, `<TaskRowActions>` shared across Kanban, List, and Detail views; group `new*` states; compute KPI counts inside `stats` `useMemo`; extract `openEventModal`; remove dead `onOpenPdf` & unused metadata in `task-presentation.tsx` / `EventModal.tsx`.
   - In `TaskCalendarView.tsx`: extract `<CalendarPopover>`, `<CalendarTaskRow>`, `<CalendarEventRow>`, loop 4 KPI cards, share option arrays with `calendar-presentation.ts`/`EventModal.tsx`/`TasksView.tsx`, reuse `<SegmentedControl>`.
7. **Clients, Catalog, Expenses, Settings, Sidebar & TrashView (~900–1,050 LOC):**
   - `src/app/clients/page.tsx`: merge Add & Edit Client modals into `<ClientFormModal mode="create" | "edit" />`.
   - `src/components/catalog/CatalogView.tsx`: merge New & Edit Catalog modals into `<CatalogItemModal>`, use `formatCents`.
   - `src/components/layout/Sidebar.tsx`: replace inline avatar block with `ProfileAvatarTile`, unify alert/inbox notification row component, drop unused `mainNavItems[].icon` imports and duplicate `<MotionConfig>`.
   - `src/app/expenses/page.tsx`: move `generateExpensesCsv` to `csv-export.ts`, use `downloadBlobFile`, data-drive 4 expense presets, simplify receipt modal handler.
   - `src/app/settings/page.tsx` & `src/components/trash/TrashView.tsx`: unify disk/FileReader backup handlers in Settings and deduplicate `fetchTrash` in TrashView.

### Phase 7: Final Verification & Build Size Report
- Run `npx tsc --noEmit`, `npm run lint`, `npm test`, and `npm run build`.
- Compare final production LOC, `out/` bundle size, and `dist-electron/` bundle size against baseline (`117,055 LOC`, `out/` 5.6 MB, `dist-electron/` 1.0 MB).

---

## 4. Critical Invariants & Guardrails

- **Packaging & ASAR Unpack:** `electron/backup-writer.ts`, `atomic-write.ts`, `backup-format.ts`, and `ocr-worker.ts` are unpacked from ASAR (`tsup.config.ts`, `electron-builder.yml`); never import `electron`, `./db`, or `./managed-files` into them.
- **Async IPC Handlers:** Keep `async` on IPC handlers asserted with `await expect(handler(...)).rejects.toThrow(...)` (e.g., `invoices:update`, `invoices:setStatus`).
- **Playwright E2E Selectors (`tests/electron/*.spec.ts`):** Preserve exact accessible labels, roles, placeholders, `title`s, and button copy across Invoices, Quotes, Tasks/Calendar, and Outsourcing.
- **Test Contracts:** Keep `echarts`/`zrender` in dependencies (`section5-desktop-tweaks.test.ts` checks `THIRD_PARTY_NOTICES.txt`), `WIDGET_CATALOG` entries (`menu_and_charts.test.ts`), `>= 124` exported icons (`hairline-icons.test.ts`), and all exported DB/AI/PDF/CSV/backup test helpers.
- **Privacy Guard:** Never introduce personal or institutional names flagged by `electron/test/audit-regressions.test.ts` anywhere in `src/` or `electron/`.
- **Branch Isolation (`AGENTS.md`):** Keep work on `main` isolated from `UI-Rework` and member branches; always push with explicit refspecs (`git push origin main`).
