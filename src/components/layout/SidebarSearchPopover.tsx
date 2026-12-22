"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, m } from "motion/react";
import { Search, X } from "@/components/icons";
import { MotionSurface } from "@/components/ui/MotionSurface";
import { useData } from "@/lib/data/DataProvider";
import { invoiceDescriptions } from "@/lib/invoice-summary";
import { formatShortcut } from "@/lib/platform-shortcuts";
import { POPOVER_INITIAL_SCALE, SPRING_LIQUID_BUTTON } from "@/lib/motion";

export interface SearchResult {
  title: string;
  kind: string;
  href: string;
  keywords?: string;
  shortcut?: number;
}

interface SidebarSearchPopoverProps {
  sheenId: string;
  isMac: boolean;
  pages: { name: string; href: string }[];
  creationCommands: SearchResult[];
  settingsCommands: { title: string; tab: string; keywords: string }[];
  recordLink: (base: string, param: string, id: string) => string;
  onClose: () => void;
}

export function SidebarSearchPopover({
  sheenId,
  isMac,
  pages,
  creationCommands,
  settingsCommands,
  recordLink,
  onClose,
}: SidebarSearchPopoverProps) {
  const router = useRouter();
  const {
    invoices,
    clients,
    tasks,
    catalogItems,
    expenses,
    vendors,
    workOrders,
  } = useData();
  const [searchFocused, setSearchFocused] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeResult, setActiveResult] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => searchInputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, []);

  const searchIndex = useMemo<SearchResult[]>(() => {
    return [
      ...creationCommands,
      ...pages.map((page) => ({
        title: page.name,
        kind: "Page",
        href: page.href,
      })),
      { title: "Settings", kind: "Page", href: "/settings" },
      { title: "Support", kind: "Page", href: "/support" },
      ...settingsCommands.map(({ title, tab, keywords }) => ({
        title,
        keywords,
        kind: "Settings",
        href: `/settings?section=${tab}`,
      })),
      ...invoices.map((i) => ({
        title: `${i.code} · ${i.clientName}`,
        kind: "Invoice",
        href: recordLink("/invoices", "record", i.id),
        keywords: [
          i.title,
          i.clientEmail,
          i.status,
          i.currency,
          ...invoiceDescriptions(i),
        ].join(" "),
      })),
      ...clients.map((c) => ({
        title: c.name,
        kind: "Client",
        href: recordLink("/clients", "record", c.id),
        keywords: [
          c.category,
          c.email,
          c.contactPerson,
          c.phone,
          c.whatsappPhone,
          c.relationshipNotes,
          c.billingAddress,
        ].join(" "),
      })),
      ...tasks.map((task) => ({
        title: task.title,
        kind: "Task",
        href: recordLink("/tasks", "task", task.id),
        keywords: [
          task.description,
          task.clientName,
          task.status,
          task.category,
        ].join(" "),
      })),
      ...expenses.map((expense) => ({
        title: expense.merchant || expense.description || "Expense",
        kind: "Expense",
        href: recordLink("/expenses", "expense", expense.id),
        keywords: [
          expense.description,
          expense.category,
          expense.currency,
        ].join(" "),
      })),
      ...catalogItems.map((item) => ({
        title: item.title,
        kind: "Catalog item",
        href: recordLink("/catalog", "item", item.id),
        keywords: [item.sku, item.category, item.description].join(" "),
      })),
      ...vendors.map((vendor) => ({
        title: vendor.name,
        kind: "Vendor",
        href: recordLink("/outsourcing", "vendor", vendor.id),
        keywords: [vendor.service, vendor.email, vendor.phone].join(" "),
      })),
      ...workOrders.map((order) => ({
        title: `VND-INV-${order.id.slice(-8).toUpperCase()} · ${order.taskTitle || order.scope}`,
        kind: "Work order",
        href: recordLink("/outsourcing", "order", order.id),
        keywords: [
          order.vendorName,
          order.scope,
          order.invoiceCode,
          order.clientName,
        ].join(" "),
      })),
    ];
  }, [
    creationCommands,
    pages,
    settingsCommands,
    recordLink,
    invoices,
    clients,
    tasks,
    expenses,
    catalogItems,
    vendors,
    workOrders,
  ]);

  const searchResults = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query)
      return searchIndex.filter(
        (entry) => entry.kind === "Create" || entry.kind === "Page",
      );
    const tokens = query.split(/\s+/);
    return searchIndex
      .filter((entry) => {
        const text =
          `${entry.title} ${entry.kind} ${entry.keywords || ""}`.toLowerCase();
        return tokens.every((token) => text.includes(token));
      })
      .sort(
        (a, b) =>
          Number(b.title.toLowerCase().includes(query)) -
          Number(a.title.toLowerCase().includes(query)),
      )
      .slice(0, 60);
  }, [searchIndex, searchQuery]);

  const selectedResult = Math.min(activeResult, searchResults.length - 1);

  const activateResult = (entry: SearchResult) => {
    onClose();
    router.push(entry.href);
  };

  const onSearchKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.altKey && /^Digit[1-7]$/.test(event.code)) {
      event.preventDefault();
      activateResult(creationCommands[Number(event.code.slice(-1)) - 1]);
      return;
    }
    if (event.key === "Enter" && selectedResult >= 0) {
      event.preventDefault();
      activateResult(searchResults[selectedResult]);
    } else if (
      (event.key === "ArrowDown" || event.key === "ArrowUp") &&
      searchResults.length
    ) {
      event.preventDefault();
      const next =
        (selectedResult +
          (event.key === "ArrowDown" ? 1 : -1) +
          searchResults.length) %
        searchResults.length;
      setActiveResult(next);
      document
        .getElementById(`${sheenId}-search-${next}`)
        ?.scrollIntoView({ block: "nearest" });
    }
  };

  return (
    <MotionSurface
      key="search"
      kind="menu"
      id="search-popover"
      style={{ transformOrigin: "top right" }}
      className="workspace-popover absolute right-0 mt-3 w-[360px] rounded-[20px] bg-surface border border-line-neutral-200 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.14)] p-3 z-50"
    >
      <div className="relative flex items-center">
        {!searchFocused && searchQuery.length === 0 && (
          <Search
            aria-hidden="true"
            className="w-4 h-4 text-content-neutral-400 absolute left-3 pointer-events-none"
          />
        )}
        <input
          ref={searchInputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setActiveResult(0);
          }}
          onKeyDown={onSearchKey}
          role="combobox"
          aria-label="Search workspace records and actions"
          aria-expanded={true}
          aria-autocomplete="list"
          aria-controls={`${sheenId}-search-results`}
          aria-activedescendant={
            selectedResult >= 0
              ? `${sheenId}-search-${selectedResult}`
              : undefined
          }
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          placeholder="Search records, settings and actions…"
          style={{
            paddingLeft:
              !searchFocused && searchQuery.length === 0 ? "40px" : "14px",
            paddingRight: searchQuery.length > 0 ? "34px" : "14px",
          }}
          className="ui-field w-full h-9 !min-h-[36px] rounded-[11px] bg-surface-neutral-100 border border-transparent focus:border-line-neutral-300 focus:bg-surface text-[13px] text-content-neutral-900 outline-none"
        />
        <AnimatePresence initial={false}>
          {searchQuery && (
            <m.button
              data-motion-control="true"
              key="clear-search"
              type="button"
              initial={{
                opacity: 0,
                scale: POPOVER_INITIAL_SCALE,
              }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: POPOVER_INITIAL_SCALE }}
              transition={SPRING_LIQUID_BUTTON}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setSearchQuery("");
                setActiveResult(0);
                setSearchFocused(true);
                searchInputRef.current?.focus();
              }}
              className="absolute right-2 text-content-neutral-400 hover:text-content-neutral-700 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </m.button>
          )}
        </AnimatePresence>
      </div>

      <div
        id={`${sheenId}-search-results`}
        role="listbox"
        aria-label="Workspace search results"
        className="mt-3 max-h-[325px] overflow-y-auto space-y-1 pr-1"
      >
        {searchResults.map((entry, index) => (
          <div
            id={`${sheenId}-search-${index}`}
            key={entry.href}
            role="option"
            aria-selected={selectedResult === index}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => activateResult(entry)}
            className={`cursor-pointer rounded-lg px-3 py-2 flex items-center gap-2 ${selectedResult === index ? "bg-accent-faint" : "hover:bg-surface-neutral-100"}`}
          >
            <span className="text-sm text-content-neutral-950 truncate flex-1">
              {entry.title}
            </span>
            <span className="text-xs text-content-neutral-600 shrink-0">
              {entry.kind}
            </span>
            {entry.shortcut && (
              <kbd className="text-xs text-content-neutral-600 shrink-0">
                {formatShortcut(`Alt+${entry.shortcut}`, isMac)}
              </kbd>
            )}
          </div>
        ))}
      </div>
      {!searchResults.length && (
        <p role="status" className="px-3 py-4 text-sm text-content-neutral-600">
          No matches found.
        </p>
      )}
      <p className="mt-2 border-t border-line-neutral-100 pt-2 text-xs text-content-neutral-600">
        <span className="text-accent">↑ ↓</span> Navigate ·{" "}
        <span className="text-accent">Enter</span> Open ·{" "}
        <span className="text-accent">Esc</span> Close
      </p>
    </MotionSurface>
  );
}
