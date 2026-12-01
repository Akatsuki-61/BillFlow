"use client";

import React, {
  useState,
  useRef,
  useEffect,
  useMemo,
  useId,
  useCallback,
} from "react";
import Link from "next/link";
import { MotionConfig } from "motion/react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  Check,
  CheckCheck,
  Sparkles,
  Search,
  Bell,
  Settings,
  HelpCircle,
  Sun,
  Moon,
  Monitor,
  ArrowUpRight,
  Receipt,
  Users,
  ClipboardList,
  Shapes,
  CreditCard,
  GitFork,
  BarChart3,
  LayoutGrid,
  Lock,
  UsersRound,
  Compass,
  Keyboard,
} from "@/components/icons";
import { GlassButton, GlassLens, GlassTabs } from "@/components/liquid-glass";
import { GlassSearch, type GlassSearchLayer } from "@/components/liquid-glass/glass-search";
import { GlassPopover, GlassPopoverContent, GlassPopoverTrigger } from "@/components/liquid-glass/glass-popover";

import { useAiCapture } from "@/context/AiCaptureContext";

import { isNavActive } from "@/lib/navigation";
import { canPinToDashboard } from "@/lib/widgets/widgetDefinitions";
import { useData } from "@/lib/data/DataProvider";
import { useReportingData } from "@/context/ReportingContext";
import { useTheme } from "@/context/ThemeContext";
import { useWidgetContext } from "@/context/WidgetContext";
import { useProfiles } from "@/context/ProfileContext";
import { formatShortcut, useIsMac } from "@/lib/platform-shortcuts";
import {
  PROFILE_AVATAR_ICONS,
  PROFILE_ACCENT_STYLES,
  ProfileAvatarTile,
} from "@/components/profiles/ProfileAvatarTile";
import { localDateKey } from "@/lib/visual-metrics";
import {
  buildWorkspaceNotifications,
  getNotificationPreferences,
  getReadNotificationIds,
  getSentOsNotificationIds,
  markAllNotificationsRead,
  markNotificationRead,
  markOsNotificationsSent,
  NOTIFICATIONS_UPDATED_EVENT,
  type NotificationPreferences,
} from "@/lib/notifications";

interface NavItem {
  id: string;
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const mainNavItems: NavItem[] = [
  { id: "dashboard", name: "Home", href: "/", icon: LayoutGrid },
  { id: "invoices", name: "Invoices", href: "/invoices", icon: Receipt },
  { id: "clients", name: "Clients", href: "/clients", icon: Users },
  { id: "catalog", name: "Catalog", href: "/catalog", icon: Shapes },
  { id: "expenses", name: "Expenses", href: "/expenses", icon: CreditCard },
  {
    id: "outsourcing",
    name: "Outsourcing",
    href: "/outsourcing",
    icon: GitFork,
  },
  { id: "tasks", name: "Tasks", href: "/tasks", icon: ClipboardList },
  { id: "analytics", name: "Analytics", href: "/analytics", icon: BarChart3 },
];

const creationCommands = [
  { title: "New invoice", href: "/invoices?new=1" },
  { title: "New client", href: "/clients?create=1" },
  { title: "New task", href: "/tasks?create=1" },
  { title: "Log expense", href: "/expenses?create=1" },
  { title: "New catalog item", href: "/catalog?create=1" },
  { title: "New vendor", href: "/outsourcing?create=vendor" },
  { title: "New work order", href: "/outsourcing?create=order" },
].map((command, index) => ({
  ...command,
  kind: "Create",
  shortcut: index + 1,
}));

const settingsCommands = [
  {
    title: "Business profile",
    tab: "profile",
    keywords:
      "name role avatar photo accent color primary currency invoice prefix email bank account contact workspace studio phone website address tax id wise paypal password pin security",
  },
  {
    title: "Invoice defaults",
    tab: "invoices",
    keywords:
      "payment terms template logo tax exchange rate PDF download folder export save due date notes numbering sequence signature delivery destination activity history",
  },
  {
    title: "Backup & data",
    tab: "data",
    keywords:
      "data backup import export storage database restore reset clear full application factory privacy",
  },
  {
    title: "Appearance",
    tab: "appearance",
    keywords:
      "theme dark light display date format typeface fonts density spacing notification placement",
  },
  {
    title: "AI & Capture",
    tab: "ai",
    keywords:
      "ai ocr screenshot smart capture llm local model qwen minilm whatsapp email extract invoice",
  },
];

type SearchResult = {
  title: string;
  kind: string;
  href: string;
  keywords?: string;
  shortcut?: number;
};

const recordLink = (route: string, key: string, id: string) =>
  `${route}?${key}=${encodeURIComponent(id)}`;

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    invoices,
    clients,
    tasks,
    catalogItems,
    expenses,
    vendors,
    workOrders,
    isLoading: isDataLoading,
  } = useData();
  const { preference, setPreference } = useTheme();
  const { isOpen: aiCaptureOpen, toggleDrawer: toggleAiCapture } =
    useAiCapture();
  const { convert, currency: reportingCurrency } = useReportingData();
  const {
    profiles,
    activeProfile,
    desktopSetup,
    maxProfiles,
    isGateOpen,
    isLocked,
    openProfileGate,
    lockCurrentProfile,
  } = useProfiles();
  const ActiveProfileIcon =
    PROFILE_AVATAR_ICONS[activeProfile.avatar] ?? UsersRound;
  const activeProfileStyle =
    PROFILE_ACCENT_STYLES[activeProfile.accent] ?? PROFILE_ACCENT_STYLES.blue;
  const {
    pinToDashboard,
    draggedWidgetId,
    isDragging,
    dragSource,
    isHomeDropOver,
    setIsHomeDropOver,
    endWidgetDrag,
  } = useWidgetContext();

  const [searchOpen, setSearchOpen] = useState(false);
  const [activityDay, setActivityDay] = useState(localDateKey);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationPrefs, setNotificationPrefs] =
    useState<NotificationPreferences>(() =>
      getNotificationPreferences(activeProfile?.id),
    );
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() =>
    getReadNotificationIds(activeProfile?.id),
  );

  useEffect(() => {
    const syncNotificationState = () => {
      setNotificationPrefs(getNotificationPreferences(activeProfile?.id));
      setReadNotificationIds(getReadNotificationIds(activeProfile?.id));
    };
    syncNotificationState();
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, syncNotificationState);
    return () => {
      window.removeEventListener(
        NOTIFICATIONS_UPDATED_EVENT,
        syncNotificationState,
      );
    };
  }, [activeProfile?.id]);

  const searchRef = useRef<HTMLDivElement>(null);
  const searchOverlayRef = useRef<HTMLDivElement>(null);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const sheenId = useId();
  const isMac = useIsMac();

  const openSearch = useCallback(() => {
    setSearchOpen(true);
    setNotificationsOpen(false);
    setProfileOpen(false);
  }, []);

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
  }, []);

  const toggleSearch = useCallback(() => {
    if (searchOpen) {
      closeSearch();
    } else {
      openSearch();
    }
  }, [searchOpen, closeSearch, openSearch]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        searchOpen &&
        searchRef.current &&
        !searchRef.current.contains(target) &&
        (!searchOverlayRef.current || !searchOverlayRef.current.contains(target))
      ) {
        closeSearch();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [searchOpen, closeSearch]);

  useEffect(() => {
    if (searchOpen) {
      const timer = setTimeout(() => {
        searchOverlayRef.current?.querySelector<HTMLInputElement>("input")?.focus();
      }, 40);
      return () => clearTimeout(timer);
    }
  }, [searchOpen]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (isGateOpen) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        toggleSearch();
        return;
      }
      if (event.key !== "Escape") return;
      if (searchOpen) {
        closeSearch();
        searchTriggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [searchOpen, toggleSearch, closeSearch, isGateOpen]);

  useEffect(() => {
    const timer = setInterval(() => setActivityDay(localDateKey()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const activeAlerts = useMemo(
    () =>
      buildWorkspaceNotifications({
        today: activityDay,
        invoices,
        tasks,
        workOrders,
        reportingCurrency,
        convert,
        preferences: notificationPrefs,
      }),
    [
      activityDay,
      invoices,
      tasks,
      workOrders,
      convert,
      reportingCurrency,
      notificationPrefs,
    ],
  );

  const readNotificationSet = useMemo(
    () => new Set(readNotificationIds),
    [readNotificationIds],
  );

  const unreadAlerts = useMemo(
    () => activeAlerts.filter((alert) => !readNotificationSet.has(alert.id)),
    [activeAlerts, readNotificationSet],
  );

  const inFlightOsIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (
      !activeProfile?.id ||
      isLocked ||
      isDataLoading ||
      desktopSetup?.permissionsPending ||
      desktopSetup?.notificationsEnabled === false ||
      !window.billflow?.digest?.notify
    ) {
      return;
    }
    const profileId = activeProfile.id;
    const day = activityDay;
    const sentSet = new Set(getSentOsNotificationIds(day, profileId));
    const pendingKey = (id: string) => `${profileId}:${day}:${id}`;
    const unsent = unreadAlerts.filter(
      (alert) =>
        !sentSet.has(alert.id) &&
        !inFlightOsIdsRef.current.has(pendingKey(alert.id)),
    );
    if (unsent.length === 0) return;

    const unsentIds = unsent.map((alert) => alert.id);
    const inFlightKeys = unsentIds.map(pendingKey);
    for (const key of inFlightKeys) inFlightOsIdsRef.current.add(key);

    const payload =
      unsent.length === 1
        ? {
            title: unsent[0].title,
            body: [unsent[0].detail, unsent[0].amount]
              .filter(Boolean)
              .join(" · "),
            route: unsent[0].href.split("?")[0],
          }
        : {
            title: `BillFlow · ${unsent.length} workspace notifications`,
            body:
              unsent
                .slice(0, 3)
                .map((item) =>
                  item.amount ? `${item.title} (${item.amount})` : item.title,
                )
                .join(" · ") +
              (unsent.length > 3 ? ` +${unsent.length - 3} more` : ""),
            route: unsent[0].href.split("?")[0],
          };

    void window.billflow.digest
      .notify(payload)
      .then((result) => {
        if (result?.sent) {
          markOsNotificationsSent(day, unsentIds, profileId);
        }
      })
      .catch(() => {})
      .finally(() => {
        for (const key of inFlightKeys) inFlightOsIdsRef.current.delete(key);
      });
  }, [
    activeProfile?.id,
    activityDay,
    desktopSetup?.notificationsEnabled,
    desktopSetup?.permissionsPending,
    isDataLoading,
    isLocked,
    unreadAlerts,
  ]);

  const searchIndex = useMemo<SearchResult[]>(() => {
    if (!searchOpen) return [];
    return [
      ...creationCommands,
      ...mainNavItems.map((page) => ({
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
          ...(i.items ?? []).map((item) => item.description),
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
    searchOpen,
    invoices,
    clients,
    tasks,
    expenses,
    catalogItems,
    vendors,
    workOrders,
  ]);
  const searchLayers = useMemo<GlassSearchLayer[]>(() => {
    if (!searchOpen) return [];
    type LayerDef = {
      value: string;
      label: string;
      icon: React.ReactNode;
      entries: SearchResult[];
    };
    const defs: LayerDef[] = [
      {
        value: "Invoice",
        label: "Invoice",
        icon: <Receipt className="w-4 h-4" />,
        entries: searchIndex.filter((e) => e.kind === "Invoice"),
      },
      {
        value: "Client",
        label: "Client",
        icon: <Users className="w-4 h-4" />,
        entries: searchIndex.filter((e) => e.kind === "Client"),
      },
      {
        value: "Task",
        label: "Task",
        icon: <ClipboardList className="w-4 h-4" />,
        entries: searchIndex.filter((e) => e.kind === "Task"),
      },
      {
        value: "Settings",
        label: "Settings",
        icon: <Settings className="w-4 h-4" />,
        entries: searchIndex.filter((e) => e.kind === "Settings"),
      },
      {
        value: "Vendor",
        label: "Vendor",
        icon: <UsersRound className="w-4 h-4" />,
        entries: searchIndex.filter((e) => e.kind === "Vendor"),
      },
      {
        value: "Catalog item",
        label: "Catalog item",
        icon: <Shapes className="w-4 h-4" />,
        entries: searchIndex.filter((e) => e.kind === "Catalog item"),
      },
      {
        value: "Expense",
        label: "Expense",
        icon: <CreditCard className="w-4 h-4" />,
        entries: searchIndex.filter((e) => e.kind === "Expense"),
      },
      {
        value: "Work order",
        label: "Work order",
        icon: <GitFork className="w-4 h-4" />,
        entries: searchIndex.filter((e) => e.kind === "Work order"),
      },
      {
        value: "Create",
        label: "Create",
        icon: <Sparkles className="w-4 h-4" />,
        entries: searchIndex.filter((e) => e.kind === "Create"),
      },
      {
        value: "Page",
        label: "Page",
        icon: <LayoutGrid className="w-4 h-4" />,
        entries: searchIndex.filter((e) => e.kind === "Page"),
      },
    ];
    return defs.map((def) => {
      const items = def.entries.map((entry) => ({
        value: entry.href,
        label: entry.title,
        description: entry.shortcut
          ? formatShortcut(`Alt+${entry.shortcut}`, isMac)
          : undefined,
        keywords: entry.keywords
          ? [entry.keywords, ...entry.keywords.split(/\s+/).filter(Boolean)]
          : undefined,
      }));
      return {
        value: def.value,
        label: def.label,
        icon: def.icon,
        items,
        search: async (q: string) => {
          const trimmed = q.trim().toLowerCase();
          if (!trimmed || !trimmed.includes(" ")) return [];
          const tokens = trimmed.split(/\s+/).filter(Boolean);
          return def.entries
            .filter((entry) => {
              const haystack =
                `${entry.title} ${entry.kind} ${entry.keywords || ""}`.toLowerCase();
              return tokens.every((token) => haystack.includes(token));
            })
            .map((entry) => ({
              value: entry.href,
              label: entry.title,
              description: entry.shortcut
                ? formatShortcut(`Alt+${entry.shortcut}`, isMac)
                : undefined,
              keywords: entry.keywords ? [entry.keywords] : undefined,
            }));
        },
      };
    });
  }, [searchOpen, searchIndex, isMac]);

  const activeNavId =
    mainNavItems.find((item) => isNavActive(pathname, item.href))?.id ?? null;

  const dragClass = isGateOpen ? "app-no-drag" : "app-drag-region";

  return (
    <MotionConfig reducedMotion="user">
      <header
        className={`workspace-nav w-full shrink-0 bg-canvas select-none z-30 ${dragClass}`}
      >
        <div className={`workspace-nav-inner ${dragClass}`}>
          {/* Left: Brand Identity */}
          <div className={`flex items-center justify-self-start ${dragClass}`}>
            <Link
              href="/"
              className="flex items-center gap-2.5 shrink-0 group focus:outline-none app-no-drag cursor-pointer"
            >
              <div className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 pointer-events-none">
                <Image
                  src="/brand/logo-color.png"
                  alt=""
                  width={30}
                  height={30}
                  preload
                  className="dark:hidden"
                />
                <Image
                  src="/brand/logo-white.png"
                  alt=""
                  width={30}
                  height={30}
                  className="hidden dark:block"
                />
              </div>
              <span className="text-[20px] font-medium tracking-[-0.035em] text-content-neutral-950 leading-none pointer-events-none">
                BillFlow
              </span>
            </Link>
          </div>

          {/* Center: Middle-Aligned Horizontal Navigation with Travelling Liquid Glass Lens */}
          <nav
            aria-label="Main Navigation"
            data-glass-host=""
            className="workspace-nav-track app-no-drag relative"
          >
            <GlassLens value={activeNavId} />
            {mainNavItems.map((item) => {
              const isActive = isNavActive(pathname, item.href);
              const isHome = item.id === "dashboard";
              const canDropOnHome =
                isHome && canPinToDashboard(draggedWidgetId);
              const isHomeDropCandidate =
                canDropOnHome && isDragging && dragSource === "analytics";
              const dropState =
                isHome && isHomeDropOver
                  ? "over"
                  : isHomeDropCandidate
                    ? "ready"
                    : undefined;

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  data-tour={`nav-${item.id}`}
                  aria-current={isActive ? "page" : undefined}
                  data-drop-state={dropState}
                  onDragOver={
                    canDropOnHome
                      ? (e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "copy";
                          if (!isHomeDropOver) {
                            setIsHomeDropOver(true);
                          }
                        }
                      : undefined
                  }
                  onDragLeave={
                    canDropOnHome
                      ? (e) => {
                          const currentTarget = e.currentTarget;
                          const relatedTarget = e.relatedTarget as Node | null;
                          if (
                            !relatedTarget ||
                            !currentTarget.contains(relatedTarget)
                          ) {
                            setIsHomeDropOver(false);
                          }
                        }
                      : undefined
                  }
                  onDrop={
                    canDropOnHome
                      ? (e) => {
                          e.preventDefault();
                          setIsHomeDropOver(false);
                          const wId =
                            draggedWidgetId ||
                            e.dataTransfer.getData("text/plain");
                          if (wId) {
                            pinToDashboard(wId);
                          }
                          endWidgetDrag();
                        }
                      : undefined
                  }
                  className="workspace-nav-link"
                >
                  {isActive && !dropState && (
                    <span
                      aria-hidden="true"
                      data-glass-highlight=""
                      className="nav-active-pill [[data-glass-moving]_&]:opacity-0"
                    />
                  )}
                  <span className="relative z-20">{item.name}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right: Delicate 42px Liquid Glass Utility Circles (Smart Capture, Search, Bell, Profile) */}
          <div className="flex items-center justify-self-end gap-2.5 shrink-0 app-no-drag">
            {/* Smart Invoice Capture Drawer Trigger */}
            <GlassButton
              type="button"
              material={aiCaptureOpen ? "tinted" : "clear"}
              pull={false}
              onClick={() => {
                closeSearch();
                setNotificationsOpen(false);
                setProfileOpen(false);
                toggleAiCapture();
              }}
              aria-expanded={aiCaptureOpen}
              aria-label="Smart Capture from screenshot or message"
              title={`Smart Capture (${formatShortcut("Cmd+Shift+I", isMac)})`}
              className={`!h-[42px] w-[42px] !px-0 rounded-full ${
                aiCaptureOpen
                  ? "bg-accent-solid text-white"
                  : ""
              }`}
            >
              <Sparkles className="w-[17px] h-[17px]" strokeWidth={1.6} />
            </GlassButton>

            {/* Quick Search Trigger + Floating Multi-Layer GlassSearch */}
            <div className="relative" ref={searchRef}>
              <GlassButton
                ref={searchTriggerRef}
                type="button"
                data-tour="cmd-search"
                pull={false}
                onClick={toggleSearch}
                aria-expanded={searchOpen}
                aria-controls="search-popover"
                aria-label="Search workspace"
                title={`Search workspace (${formatShortcut("Cmd+K", isMac)})`}
                className="!h-[42px] w-[42px] !px-0 rounded-full"
              >
                <Search className="w-[17px] h-[17px]" strokeWidth={1.6} />
              </GlassButton>

              {searchOpen && (
                <div
                  ref={searchOverlayRef}
                  id="search-popover"
                  onKeyDownCapture={(event) => {
                    if (event.altKey && /^Digit[1-7]$/.test(event.code)) {
                      event.preventDefault();
                      const cmd =
                        creationCommands[Number(event.code.slice(-1)) - 1];
                      if (cmd) {
                        closeSearch();
                        router.push(cmd.href);
                      }
                    }
                  }}
                  className="fixed top-[84px] left-1/2 -translate-x-1/2 z-50 w-[min(36rem,calc(100vw-2rem))] app-no-drag"
                >
                  <GlassSearch
                    arrive
                    label="Search workspace records and actions"
                    placeholder="Search records, settings and actions…"
                    layers={searchLayers}
                    layersAfter={1200}
                    className="!w-full"
                    onAction={(item) => {
                      closeSearch();
                      router.push(item.value);
                    }}
                  />
                </div>
              )}
            </div>

            {/* Activity & Notifications GlassPopover */}
            <div className="relative" ref={notificationsRef}>
              <GlassPopover
                open={notificationsOpen}
                onOpenChange={(open) => {
                  if (open) {
                    setActivityDay(localDateKey());
                    closeSearch();
                    setProfileOpen(false);
                  }
                  setNotificationsOpen(open);
                }}
                from="top"
              >
                <GlassPopoverTrigger
                  aria-controls="notifications-popover"
                  aria-label="Workspace notifications"
                  title="Notifications & Activity"
                  className="relative !h-[42px] w-[42px] !px-0 rounded-full"
                >
                  <Bell className="w-[17px] h-[17px]" strokeWidth={1.6} />
                  {unreadAlerts.length > 0 && (
                    <span className="absolute top-[10px] right-[11px] w-[7px] h-[7px] rounded-full bg-[#ff4d2a] ring-[1.5px] ring-canvas" />
                  )}
                </GlassPopoverTrigger>

                <GlassPopoverContent
                  id="notifications-popover"
                  over="edge"
                  side="bottom"
                  align="end"
                  className="w-[360px] rounded-[22px] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-current/10">
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-medium">
                        Activity
                      </span>
                      <span className="zentra-pill-badge !py-0.5 !px-2 !text-[11px]">
                        {unreadAlerts.length} unread
                      </span>
                    </div>
                    {unreadAlerts.length > 0 && (
                      <button
                        type="button"
                        data-glass-pick=""
                        onClick={() => {
                          const next = markAllNotificationsRead(
                            activeAlerts.map((a) => a.id),
                            activeProfile?.id,
                          );
                          setReadNotificationIds(next);
                        }}
                        className="inline-flex items-center gap-1 text-[11.5px] font-medium text-accent hover:underline cursor-pointer rounded-md px-1.5 py-0.5"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Mark all as read</span>
                      </button>
                    )}
                  </div>

                  <div className="py-2 space-y-2 max-h-[320px] overflow-y-auto">
                    {activeAlerts.map((alert) => {
                      const isRead = readNotificationSet.has(alert.id);
                      return (
                        <div
                          key={alert.id}
                          className={`w-full rounded-[12px] p-2.5 transition-colors ${
                            isRead
                              ? "bg-current/[0.03] opacity-65"
                              : "bg-current/[0.05] hover:bg-current/[0.09]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={alert.href}
                              data-glass-pick=""
                              onClick={() => setNotificationsOpen(false)}
                              className="min-w-0 flex-1 text-left rounded-md"
                            >
                              <div className="flex items-center gap-1.5">
                                {!isRead && (
                                  <span
                                    aria-hidden="true"
                                    className="w-1.5 h-1.5 rounded-full bg-accent shrink-0"
                                  />
                                )}
                                <p className="text-[12.5px] font-medium truncate">
                                  {alert.title}
                                </p>
                              </div>
                              <p className="text-[11.5px] opacity-70 truncate">
                                {alert.detail}
                              </p>
                            </Link>
                            {alert.amount && (
                              <span className="text-xs font-medium tabular-nums shrink-0 text-right">
                                {alert.amount}
                              </span>
                            )}
                          </div>
                          {!isRead && (
                            <div className="mt-1.5 flex justify-end">
                              <button
                                type="button"
                                data-glass-pick=""
                                title="Mark as read"
                                aria-label={`Mark ${alert.title} as read`}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  const next = markNotificationRead(
                                    alert.id,
                                    activeProfile?.id,
                                  );
                                  setReadNotificationIds(next);
                                }}
                                className="px-2 py-0.5 rounded-[7px] border border-current/15 bg-current/[0.04] hover:bg-current/[0.09] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                <span>Mark as read</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {activeAlerts.length === 0 && (
                      <div className="py-6 text-center text-[12.5px] opacity-60">
                        No workspace alerts.
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-current/10 flex items-center justify-between gap-2">
                    <Link
                      href="/support"
                      data-glass-pick=""
                      onClick={() => setNotificationsOpen(false)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-[10px] text-[12.5px] font-medium hover:bg-current/10"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      Support & Guide
                    </Link>
                    <Link
                      href="/settings"
                      data-glass-pick=""
                      onClick={() => setNotificationsOpen(false)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-[10px] text-[12.5px] font-medium hover:bg-current/10"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      Settings
                    </Link>
                  </div>
                </GlassPopoverContent>
              </GlassPopover>
            </div>

            {/* Active Profile Avatar GlassPopover */}
            <div className="relative ml-0.5" ref={profileRef}>
              <GlassPopover
                open={profileOpen}
                onOpenChange={(open) => {
                  if (open) {
                    closeSearch();
                    setNotificationsOpen(false);
                  }
                  setProfileOpen(open);
                }}
                from="top"
              >
                <GlassPopoverTrigger
                  aria-controls="profile-popover"
                  aria-label={`Profile (${activeProfile.name}) and workspace settings`}
                  title={`${activeProfile.name} · ${activeProfile.subtitle}`}
                  style={{
                    boxShadow: profileOpen
                      ? `0 0 0 3px ${activeProfileStyle.ring}`
                      : "0 2px 8px -2px rgba(0,0,0,0.12)",
                  }}
                  className="relative !h-[42px] w-[42px] !p-[2px] rounded-full group"
                >
                  <span className="relative w-[38px] h-[38px] p-[2px] rounded-full profile-iridescent-ring flex items-center justify-center">
                    <span className="relative w-full h-full rounded-full p-[1.5px] bg-canvas flex items-center justify-center">
                    <span
                      className="relative w-full h-full rounded-full overflow-hidden flex items-center justify-center"
                      style={{
                        background: activeProfileStyle.bg,
                        color: activeProfileStyle.iconColor,
                      }}
                    >
                      {!activeProfile.photoData && (
                        <svg
                          className="absolute inset-0 w-full h-full pointer-events-none"
                          viewBox="0 0 100 100"
                          fill="none"
                          aria-hidden="true"
                        >
                          <circle
                            cx="82"
                            cy="18"
                            r="34"
                            stroke={activeProfileStyle.patternStroke}
                            strokeWidth="2.2"
                          />
                          <circle
                            cx="82"
                            cy="18"
                            r="54"
                            stroke={activeProfileStyle.patternStroke}
                            strokeWidth="1.6"
                          />
                          <path
                            d="M-10 80 Q 42 58, 110 86"
                            stroke={activeProfileStyle.patternStroke}
                            strokeWidth="2.2"
                          />
                          <rect
                            x="0"
                            y="0"
                            width="100"
                            height="48"
                            fill={`url(#${sheenId})`}
                            opacity="0.22"
                          />
                          <defs>
                            <linearGradient
                              id={sheenId}
                              x1="0"
                              y1="0"
                              x2="0"
                              y2="1"
                            >
                              <stop offset="0%" stopColor="#FFFFFF" />
                              <stop
                                offset="100%"
                                stopColor="#FFFFFF"
                                stopOpacity="0"
                              />
                            </linearGradient>
                          </defs>
                        </svg>
                      )}
                      {activeProfile.photoData ? (
                        <Image
                          unoptimized
                          src={activeProfile.photoData}
                          alt=""
                          fill
                          sizes="42px"
                          className="z-10 object-cover"
                        />
                      ) : (
                        <ActiveProfileIcon
                          className="w-4 h-4 relative z-10"
                          strokeWidth={2}
                        />
                      )}
                    </span>
                  </span>
                  </span>

                  {activeProfile.hasPassword && (
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-0.5 -right-0.5 z-20 w-3.5 h-3.5 rounded-full bg-zinc-900 text-zinc-100 ring-2 ring-canvas flex items-center justify-center shadow-xs"
                    >
                      <Lock className="w-2 h-2" strokeWidth={2.4} />
                    </span>
                  )}
                </GlassPopoverTrigger>

                <GlassPopoverContent
                  id="profile-popover"
                  over="edge"
                  side="bottom"
                  align="end"
                  className="w-[276px] rounded-[22px] p-3"
                >
                  <div className="px-2 py-2 border-b border-current/10 flex items-center gap-3">
                    <ProfileAvatarTile
                      avatar={activeProfile.avatar}
                      photoData={activeProfile.photoData}
                      accent={activeProfile.accent}
                      size="sm"
                      hasPassword={activeProfile.hasPassword}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-semibold truncate">
                        {activeProfile.name}
                      </div>
                      <div className="text-[11.5px] opacity-65 truncate">
                        {activeProfile.subtitle}
                      </div>
                    </div>
                  </div>

                  {/* Quick Theme Switcher via GlassTabs */}
                  <div className="py-2.5 px-1 border-b border-current/10">
                    <div className="px-1.5 mb-1.5 text-[11px] font-medium opacity-60">
                      Appearance
                    </div>
                    <GlassTabs
                      aria-label="Appearance theme"
                      size="sm"
                      value={preference}
                      onValueChange={(mode) => setPreference(mode)}
                      className="w-full justify-between"
                      options={[
                        {
                          value: "light",
                          label: "Light",
                          icon: <Sun className="w-3.5 h-3.5" />,
                        },
                        {
                          value: "dark",
                          label: "Dark",
                          icon: <Moon className="w-3.5 h-3.5" />,
                        },
                        {
                          value: "system",
                          label: "Auto",
                          icon: <Monitor className="w-3.5 h-3.5" />,
                        },
                      ]}
                    />
                  </div>

                  <div className="pt-1.5 space-y-0.5">
                    <button
                      type="button"
                      data-glass-pick=""
                      onClick={() => {
                        setProfileOpen(false);
                        openProfileGate("select");
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-[10px] text-[13px] font-medium hover:bg-current/10 text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <UsersRound className="w-4 h-4 opacity-70" />
                        Switch Profile
                      </span>
                      <span className="text-[11px] font-medium opacity-60">
                        {profiles.length}/{maxProfiles}
                      </span>
                    </button>

                    {activeProfile.hasPassword && (
                      <button
                        type="button"
                        data-glass-pick=""
                        onClick={() => {
                          setProfileOpen(false);
                          lockCurrentProfile();
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-[10px] text-[13px] font-medium hover:bg-current/10 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <Lock className="w-4 h-4 opacity-70" />
                          Lock Profile
                        </span>
                      </button>
                    )}

                    <Link
                      href="/settings"
                      data-glass-pick=""
                      onClick={() => setProfileOpen(false)}
                      className={`flex items-center justify-between px-2.5 py-2 rounded-[10px] text-[13px] font-medium ${
                        isNavActive(pathname, "/settings")
                          ? "bg-current/10 font-semibold"
                          : "hover:bg-current/10"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Settings className="w-4 h-4 opacity-70" />
                        Settings
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 opacity-60" />
                    </Link>
                    <Link
                      href="/support"
                      data-glass-pick=""
                      onClick={() => setProfileOpen(false)}
                      className={`flex items-center justify-between px-2.5 py-2 rounded-[10px] text-[13px] font-medium ${
                        isNavActive(pathname, "/support")
                          ? "bg-current/10 font-semibold"
                          : "hover:bg-current/10"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <HelpCircle className="w-4 h-4 opacity-70" />
                        Support & Docs
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 opacity-60" />
                    </Link>
                    <button
                      type="button"
                      data-glass-pick=""
                      onClick={() => {
                        setProfileOpen(false);
                        window.dispatchEvent(
                          new CustomEvent("billflow:start-tour"),
                        );
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-[10px] text-[13px] font-medium hover:bg-current/10 text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Compass className="w-4 h-4 opacity-70" />
                        Interactive Tour
                      </span>
                    </button>
                    <button
                      type="button"
                      data-glass-pick=""
                      onClick={() => {
                        setProfileOpen(false);
                        window.dispatchEvent(
                          new CustomEvent("billflow:open-shortcuts"),
                        );
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-[10px] text-[13px] font-medium hover:bg-current/10 text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Keyboard className="w-4 h-4 opacity-70" />
                        Keyboard Shortcuts
                      </span>
                      <kbd className="text-[11px] font-mono opacity-60">
                        {formatShortcut("Cmd+/", isMac)}
                      </kbd>
                    </button>
                  </div>
                </GlassPopoverContent>
              </GlassPopover>
            </div>
          </div>
        </div>
      </header>
    </MotionConfig>
  );
}
