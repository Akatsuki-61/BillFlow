"use client";

import React from "react";
import Link from "next/link";
import { Check, CheckCheck } from "@/components/icons";
import { MotionSurface } from "@/components/ui/MotionSurface";
import {
  clearNotificationInbox,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationInboxItem,
} from "@/lib/notifications";

interface ActiveAlertItem {
  id: string;
  title: string;
  detail: string;
  href?: string;
  amount?: string;
}

function NotificationItemRow({
  title,
  detail,
  href,
  isRead,
  badge,
  meta,
  metaClassName = "text-xs font-medium tabular-nums text-content-neutral-900 shrink-0 text-right",
  detailClassName = "text-[11.5px] text-content-neutral-600 truncate",
  markReadLabel,
  onNavigate,
  onMarkRead,
}: {
  title: string;
  detail: string;
  href?: string;
  isRead: boolean;
  badge?: React.ReactNode;
  meta?: string;
  metaClassName?: string;
  detailClassName?: string;
  markReadLabel: string;
  onNavigate: () => void;
  onMarkRead: () => void;
}) {
  const body = (
    <div className="min-w-0 flex-1 text-left">
      <div className="flex items-center gap-2">
        {!isRead && (
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full bg-accent shrink-0"
          />
        )}
        <p className="text-[12.5px] font-medium text-content-neutral-900 truncate">
          {title}
        </p>
        {badge}
      </div>
      <p className={detailClassName}>{detail}</p>
    </div>
  );

  return (
    <div
      className={`w-full rounded-[12px] p-3 transition-colors ${
        isRead
          ? "bg-surface-neutral-50/50 opacity-65"
          : "bg-surface-neutral-50 hover:bg-surface-neutral-100"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        {href ? (
          <Link
            href={href}
            onClick={onNavigate}
            className="min-w-0 flex-1 text-left"
          >
            {body}
          </Link>
        ) : (
          body
        )}
        {meta && <span className={metaClassName}>{meta}</span>}
      </div>
      {!isRead && (
        <div className="mt-1 flex justify-end">
          <button
            type="button"
            data-compact="true"
            title="Mark as read"
            aria-label={markReadLabel}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onMarkRead();
            }}
            className="px-2 py-1 rounded-[7px] border border-line-neutral-200 bg-surface hover:bg-surface-neutral-100 text-[11px] font-medium text-content-neutral-700 inline-flex items-center gap-1 cursor-pointer"
          >
            <Check className="w-3 h-3" />
            <span>Mark as read</span>
          </button>
        </div>
      )}
    </div>
  );
}

interface SidebarNotificationsPopoverProps {
  profileId?: string;
  activeAlerts: ActiveAlertItem[];
  inboxItems: NotificationInboxItem[];
  readNotificationSet: Set<string>;
  totalUnreadCount: number;
  onClose: () => void;
  onReadIdsChange: (nextIds: string[]) => void;
  onClearInbox: () => void;
}

export function SidebarNotificationsPopover({
  profileId,
  activeAlerts,
  inboxItems,
  readNotificationSet,
  totalUnreadCount,
  onClose,
  onReadIdsChange,
  onClearInbox,
}: SidebarNotificationsPopoverProps) {
  return (
    <MotionSurface
      key="notifications"
      kind="menu"
      id="notifications-popover"
      style={{ transformOrigin: "top right" }}
      className="workspace-popover absolute right-0 mt-3 w-[360px] rounded-[20px] bg-surface border border-line-neutral-200 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.14)] p-4 z-50"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-line-neutral-100">
        <div className="flex items-center gap-2">
          <span className="text-[14px] font-medium text-content-neutral-950">
            Activity
          </span>
          <span className="zentra-pill-badge !py-1 !px-2 !text-[11px]">
            {totalUnreadCount} unread
          </span>
        </div>
        {totalUnreadCount > 0 && (
          <button
            type="button"
            onClick={() => {
              const next = markAllNotificationsRead(
                [
                  ...activeAlerts.map((a) => a.id),
                  ...inboxItems.map((i) => i.id),
                ],
                profileId,
              );
              onReadIdsChange(next);
            }}
            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-accent hover:underline cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark all as read</span>
          </button>
        )}
      </div>

      <div className="pt-3 space-y-2 max-h-[380px] overflow-y-auto">
        {activeAlerts.map((alert) => (
          <NotificationItemRow
            key={alert.id}
            title={alert.title}
            detail={alert.detail}
            href={alert.href}
            isRead={readNotificationSet.has(alert.id)}
            meta={alert.amount}
            markReadLabel={`Mark ${alert.title} as read`}
            onNavigate={onClose}
            onMarkRead={() =>
              onReadIdsChange(markNotificationRead(alert.id, profileId))
            }
          />
        ))}

        {inboxItems.length > 0 && (
          <div
            className={
              activeAlerts.length > 0
                ? "pt-2 mt-2 border-t border-line-neutral-100 space-y-2"
                : "space-y-2"
            }
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-content-neutral-500">
                Recent notifications
              </span>
              <button
                type="button"
                onClick={() => {
                  clearNotificationInbox(profileId);
                  onClearInbox();
                }}
                className="text-[11px] font-medium text-content-neutral-500 hover:text-content-neutral-900 cursor-pointer"
              >
                Clear
              </button>
            </div>
            {inboxItems.map((item) => {
              const ms = Date.parse(item.createdAt);
              const timeLabel = Number.isFinite(ms)
                ? new Date(ms).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "";
              return (
                <NotificationItemRow
                  key={item.id}
                  title={item.title}
                  detail={item.detail}
                  href={item.href}
                  isRead={readNotificationSet.has(item.id)}
                  detailClassName="text-[11.5px] text-content-neutral-600 line-clamp-2"
                  meta={timeLabel || undefined}
                  metaClassName="text-[10.5px] tabular-nums text-content-neutral-400 shrink-0"
                  markReadLabel={`Mark ${item.detail} as read`}
                  badge={
                    <span
                      className={`ui-status-pill !py-0 !px-2 !text-[9.5px] ${
                        item.deliveredVia === "native"
                          ? "ui-status-pill--blue"
                          : "ui-status-pill--neutral"
                      }`}
                    >
                      {item.deliveredVia === "native" ? "Native" : "In-app"}
                    </span>
                  }
                  onNavigate={onClose}
                  onMarkRead={() =>
                    onReadIdsChange(markNotificationRead(item.id, profileId))
                  }
                />
              );
            })}
          </div>
        )}

        {activeAlerts.length === 0 && inboxItems.length === 0 && (
          <div className="py-6 text-center text-[12.5px] text-content-neutral-500">
            No workspace alerts.
          </div>
        )}
      </div>
    </MotionSurface>
  );
}
