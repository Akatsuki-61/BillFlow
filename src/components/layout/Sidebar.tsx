"use client";
import { hasActiveModal } from "@/lib/overlay-focus";
import React, {
  useState,
  useRef,
  useEffect,
  useMemo,
  useId,
  useCallback,
} from "react";
import Link from "next/link";
import { m } from "motion/react";
import { MotionPresence } from "@/components/ui/MotionSurface";
import { SPRING_NAV_GLIDE } from "@/lib/motion";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Search,
  Bell,
  Lock,
  Sparkles,
  Trash2,
} from "@/components/icons";

import { useAiCapture } from "@/context/AiCaptureContext";

import { isNavActive } from "@/lib/navigation";
import { canPinToDashboard } from "@/lib/widgets/widgetDefinitions";
import { useInvoices, useTasks, useWorkOrders } from "@/lib/data/DataProvider";
import { useReportingData } from "@/context/ReportingContext";
import { useTheme } from "@/context/ThemeContext";
import { useWidgetContext, useWidgetDrag } from "@/context/WidgetContext";
import { SidebarNotificationsPopover } from "@/components/layout/SidebarNotificationsPopover";
import { SidebarProfilePopover } from "@/components/layout/SidebarProfilePopover";
import { SidebarSearchPopover } from "@/components/layout/SidebarSearchPopover";
import { useProfiles } from "@/context/ProfileContext";
import { formatShortcut, useIsMac } from "@/lib/platform-shortcuts";
import {
  PROFILE_ACCENT_STYLES,
  ProfileAvatarTile,
} from "@/components/profiles/ProfileAvatarTile";
import { localDateKey } from "@/lib/visual-metrics";
import {
  appendNotificationInbox,
  buildWorkspaceNotifications,
  getNotificationInbox,
  getNotificationPreferences,
  getReadNotificationIds,
  getSentOsNotificationIds,
  markOsNotificationsSent,
  NOTIFICATIONS_UPDATED_EVENT,
  type NotificationInboxItem,
  type NotificationPreferences,
} from "@/lib/notifications";

interface NavItem {
  id: string;
  name: string;
  href: string;
}

const mainNavItems: NavItem[] = [
  { id: "dashboard", name: "Home", href: "/" },
  { id: "invoices", name: "Invoices", href: "/invoices" },
  { id: "clients", name: "Clients", href: "/clients" },
  { id: "catalog", name: "Catalog", href: "/catalog" },
  { id: "tasks", name: "Tasks", href: "/tasks" },
  { id: "outsourcing", name: "Outsourcing", href: "/outsourcing" },
  { id: "expenses", name: "Expenses", href: "/expenses" },
  { id: "analytics", name: "Analytics", href: "/analytics" },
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

const recordLink = (route: string, key: string, id: string) =>
  `${route}?${key}=${encodeURIComponent(id)}`;

export default function Sidebar() {
  const pathname = usePathname();
  const { invoices, isLoading: isDataLoading } = useInvoices();
  const { tasks } = useTasks();
  const { workOrders } = useWorkOrders();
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
  const activeProfileStyle =
    PROFILE_ACCENT_STYLES[activeProfile.accent] ?? PROFILE_ACCENT_STYLES.blue;
  const { pinToDashboard } = useWidgetContext();
  const {
    draggedWidgetId,
    isDragging,
    dragSource,
    isHomeDropOver,
    setIsHomeDropOver,
    endWidgetDrag,
  } = useWidgetDrag();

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
  const [inboxItems, setInboxItems] = useState<NotificationInboxItem[]>(() =>
    getNotificationInbox(activeProfile?.id),
  );

  useEffect(() => {
    const syncNotificationState = () => {
      setNotificationPrefs(getNotificationPreferences(activeProfile?.id));
      setReadNotificationIds(getReadNotificationIds(activeProfile?.id));
      setInboxItems(getNotificationInbox(activeProfile?.id));
    };
    syncNotificationState();
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, syncNotificationState);
    const unsubscribeMainInbox =
      window.billflow?.integrations?.onNotificationInboxEntry?.((entry) => {
        appendNotificationInbox(
          {
            title: entry.title,
            detail: entry.detail,
            href: entry.href,
            variant: entry.variant ?? "info",
            deliveredVia: entry.deliveredVia ?? "native",
          },
          activeProfile?.id,
        );
      });
    return () => {
      window.removeEventListener(
        NOTIFICATIONS_UPDATED_EVENT,
        syncNotificationState,
      );
      unsubscribeMainInbox?.();
    };
  }, [activeProfile?.id]);

  const searchRef = useRef<HTMLDivElement>(null);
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
      if (searchRef.current && !searchRef.current.contains(target)) {
        closeSearch();
      }
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(target)
      ) {
        setNotificationsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [closeSearch]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (isGateOpen) return;
      if (event.defaultPrevented || hasActiveModal()) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        toggleSearch();
        return;
      }
      if (event.key !== "Escape") return;
      const openRef = searchOpen
        ? searchRef
        : notificationsOpen
          ? notificationsRef
          : profileOpen
            ? profileRef
            : null;
      closeSearch();
      setNotificationsOpen(false);
      setProfileOpen(false);
      openRef?.current?.querySelector<HTMLButtonElement>("button")?.focus();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [
    searchOpen,
    notificationsOpen,
    profileOpen,
    toggleSearch,
    closeSearch,
    isGateOpen,
  ]);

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

  const unreadInboxItems = useMemo(
    () => inboxItems.filter((item) => !readNotificationSet.has(item.id)),
    [inboxItems, readNotificationSet],
  );

  const totalUnreadCount = unreadAlerts.length + unreadInboxItems.length;

  const inFlightOsIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (
      !activeProfile?.id ||
      isLocked ||
      isDataLoading ||
      desktopSetup?.permissionsPending ||
      desktopSetup?.notificationsEnabled !== true ||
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

  const dragClass = isGateOpen ? "app-no-drag" : "app-drag-region";
  const trashActive = isNavActive(pathname, "/trash");

  return (
      <header
        className={`workspace-nav w-full shrink-0 bg-canvas select-none z-30 ${dragClass}`}
      >
        <div className={`workspace-nav-inner ${dragClass}`}>
          {/* Left: Brand Identity */}
          <div className={`flex items-center justify-self-start ${dragClass}`}>
            <Link
              href="/"
              className="flex items-center gap-3 shrink-0 group focus:outline-none app-no-drag cursor-pointer"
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

          {/* Center: Middle-Aligned Horizontal Navigation */}
          <nav
            aria-label="Main Navigation"
            className="workspace-nav-track app-no-drag"
          >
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
                    <m.span
                      aria-hidden="true"
                      className="nav-active-pill"
                      layoutId="main-nav-active"
                      transition={SPRING_NAV_GLIDE}
                    />
                  )}
                  {item.name}
                </Link>
              );
            })}
          </nav>

          {/* Right: Delicate 42px Hairline Utility Circles (Smart Capture, Trash, Search, Bell, Profile) */}
          <div className="flex items-center justify-self-end gap-3 shrink-0 app-no-drag">
            {/* Smart Invoice Capture Drawer Trigger */}
            <button
              type="button"
              onClick={() => {
                closeSearch();
                setNotificationsOpen(false);
                setProfileOpen(false);
                toggleAiCapture();
              }}
              aria-expanded={aiCaptureOpen}
              aria-label="Smart Capture from screenshot or message"
              title={`Smart Capture (${formatShortcut("Cmd+Shift+I", isMac)})`}
              className={`w-[42px] h-[42px] rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                aiCaptureOpen
                  ? "border-accent bg-accent-faint text-accent shadow-[0_2px_10px_-2px_color-mix(in_srgb,var(--theme-accent-solid)_30%,transparent)]"
                  : "border-line-neutral-300/80 dark:border-line-neutral-200 bg-transparent hover:bg-surface-bright text-content-neutral-900"
              }`}
            >
              <Sparkles className="w-[17px] h-[17px]" strokeWidth={1.6} />
            </button>

            {/* Quick Trash Bin Shortcut */}
            <Link
              href="/trash"
              onClick={() => {
                closeSearch();
                setNotificationsOpen(false);
                setProfileOpen(false);
              }}
              aria-current={trashActive ? "page" : undefined}
              aria-label="Open Trash"
              title="Trash"
              className={`w-[42px] h-[42px] rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                trashActive
                  ? "border-accent bg-accent-faint text-accent shadow-[0_2px_10px_-2px_color-mix(in_srgb,var(--theme-accent-solid)_30%,transparent)]"
                  : "border-line-neutral-300/80 dark:border-line-neutral-200 bg-transparent hover:bg-surface-bright text-content-neutral-900"
              }`}
            >
              <Trash2 className="w-[17px] h-[17px]" strokeWidth={1.6} />
            </Link>

            {/* Quick Search Popover */}
            <div className="relative" ref={searchRef}>
              <button
                type="button"
                data-tour="cmd-search"
                onClick={toggleSearch}
                aria-expanded={searchOpen}
                aria-controls="search-popover"
                aria-label="Search workspace"
                title={`Search workspace (${formatShortcut("Cmd+K", isMac)})`}
                className="w-[42px] h-[42px] rounded-full border border-line-neutral-300/80 dark:border-line-neutral-200 bg-transparent hover:bg-surface-bright flex items-center justify-center text-content-neutral-900 cursor-pointer"
              >
                <Search className="w-[17px] h-[17px]" strokeWidth={1.6} />
              </button>

              <MotionPresence>
                {searchOpen && (
                  <SidebarSearchPopover
                    key="search"
                    sheenId={sheenId}
                    isMac={isMac}
                    pages={mainNavItems}
                    creationCommands={creationCommands}
                    settingsCommands={settingsCommands}
                    recordLink={recordLink}
                    onClose={closeSearch}
                  />
                )}
              </MotionPresence>
            </div>

            {/* Activity & Notifications Button */}
            <div className="relative" ref={notificationsRef}>
              <button
                type="button"
                onClick={() => {
                  setActivityDay(localDateKey());
                  setNotificationsOpen((prev) => !prev);
                  closeSearch();
                  setProfileOpen(false);
                }}
                aria-expanded={notificationsOpen}
                aria-controls="notifications-popover"
                aria-label="Workspace notifications"
                title="Notifications & Activity"
                className="relative w-[42px] h-[42px] rounded-full border border-line-neutral-300/80 dark:border-line-neutral-200 bg-transparent hover:bg-surface-bright flex items-center justify-center text-content-neutral-900 cursor-pointer"
              >
                <Bell className="w-[17px] h-[17px]" strokeWidth={1.6} />
                {totalUnreadCount > 0 && (
                  <span className="absolute top-[10px] right-[11px] w-[7px] h-[7px] rounded-full bg-[#ff4d2a] ring-[1.5px] ring-canvas" />
                )}
              </button>

              <MotionPresence>
                {notificationsOpen && (
                  <SidebarNotificationsPopover
                    profileId={activeProfile?.id}
                    activeAlerts={activeAlerts}
                    inboxItems={inboxItems}
                    readNotificationSet={readNotificationSet}
                    totalUnreadCount={totalUnreadCount}
                    onClose={() => setNotificationsOpen(false)}
                    onReadIdsChange={setReadNotificationIds}
                    onClearInbox={() => setInboxItems([])}
                  />
                )}
              </MotionPresence>
            </div>

            {/* Active Profile Avatar Button (crisp 2px iridescent conic ring + white inner spacer) */}
            <div className="relative ml-1" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  closeSearch();
                  setNotificationsOpen(false);
                }}
                aria-expanded={profileOpen}
                aria-controls="profile-popover"
                aria-label={`Profile (${activeProfile.name}) and workspace settings`}
                title={`${activeProfile.name} · ${activeProfile.subtitle}`}
                style={{
                  boxShadow: profileOpen
                    ? `0 0 0 3px ${activeProfileStyle.ring}`
                    : "0 2px 8px -2px rgba(0,0,0,0.12)",
                }}
                className="relative w-[42px] h-[42px] p-1 rounded-full profile-iridescent-ring flex items-center justify-center cursor-pointer group transition-[transform,box-shadow] duration-200 hover:scale-105"
              >
                <span className="relative w-full h-full rounded-full ring-2 ring-canvas bg-canvas flex items-center justify-center">
                  <ProfileAvatarTile
                    avatar={activeProfile.avatar}
                    photoData={activeProfile.photoData}
                    accent={activeProfile.accent}
                    size="sm"
                    shape="circle"
                    className="w-full h-full"
                  />
                </span>

                {activeProfile.hasPassword && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 -right-0.5 z-20 w-3.5 h-3.5 rounded-full bg-zinc-900 text-zinc-100 ring-2 ring-canvas flex items-center justify-center shadow-xs"
                  >
                    <Lock className="w-2 h-2" strokeWidth={2.4} />
                  </span>
                )}
              </button>

              <MotionPresence>
                {profileOpen && (
                  <SidebarProfilePopover
                    pathname={pathname}
                    activeProfile={activeProfile}
                    profilesCount={profiles.length}
                    maxProfiles={maxProfiles}
                    preference={preference}
                    isMac={isMac}
                    onSetPreference={setPreference}
                    onClose={() => setProfileOpen(false)}
                    onSwitchProfile={() => openProfileGate("select")}
                    onLockProfile={lockCurrentProfile}
                  />
                )}
              </MotionPresence>
            </div>
          </div>
        </div>
      </header>
  );
}
