"use client";

import Link from "next/link";
import { m } from "motion/react";
import {
  ArrowUpRight,
  Compass,
  HelpCircle,
  Keyboard,
  Lock,
  Monitor,
  Moon,
  Settings,
  Sun,
  Trash2,
  UsersRound,
} from "@/components/icons";
import { MotionSurface } from "@/components/ui/MotionSurface";
import { ProfileAvatarTile } from "@/components/profiles/ProfileAvatarTile";
import { SPRING_NAV_GLIDE } from "@/lib/motion";
import { isNavActive } from "@/lib/navigation";
import { formatShortcut } from "@/lib/platform-shortcuts";
import type { UserProfile } from "@/types/profiles";
import type { ThemePreference } from "@/lib/theme";

interface SidebarProfilePopoverProps {
  pathname: string;
  activeProfile: UserProfile;
  profilesCount: number;
  maxProfiles: number;
  preference: ThemePreference;
  isMac: boolean;
  onSetPreference: (
    next: ThemePreference,
    options?: { trigger?: HTMLElement | null },
  ) => void;
  onClose: () => void;
  onSwitchProfile: () => void;
  onLockProfile: () => void;
}

export function SidebarProfilePopover({
  pathname,
  activeProfile,
  profilesCount,
  maxProfiles,
  preference,
  isMac,
  onSetPreference,
  onClose,
  onSwitchProfile,
  onLockProfile,
}: SidebarProfilePopoverProps) {
  return (
    <MotionSurface
      key="profile"
      kind="menu"
      id="profile-popover"
      style={{ transformOrigin: "top right" }}
      className="workspace-popover absolute right-0 mt-3 w-[272px] rounded-[20px] bg-surface border border-line-neutral-200 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.14)] p-3 z-50"
    >
      <div className="px-2 py-2 border-b border-line-neutral-100 flex items-center gap-3">
        <ProfileAvatarTile
          avatar={activeProfile.avatar}
          photoData={activeProfile.photoData}
          accent={activeProfile.accent}
          size="sm"
          hasPassword={activeProfile.hasPassword}
        />
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-semibold text-content-neutral-950 truncate">
            {activeProfile.name}
          </div>
          <div className="text-[11.5px] text-content-neutral-500 truncate">
            {activeProfile.subtitle}
          </div>
        </div>
      </div>

      {/* Quick Theme Switcher */}
      <div className="py-2 px-1 border-b border-line-neutral-100">
        <div className="px-2 mb-1 text-[11px] font-medium text-content-neutral-400">
          Appearance
        </div>
        <div
          className="ui-segmented ui-segmented--compact !grid grid-cols-3 w-full"
          role="group"
          aria-label="Appearance theme"
        >
          {(
            [
              { id: "light", label: "Light", icon: Sun },
              { id: "dark", label: "Dark", icon: Moon },
              { id: "system", label: "Auto", icon: Monitor },
            ] as const
          ).map((mode) => {
            const ModeIcon = mode.icon;
            const active = preference === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                aria-pressed={active}
                data-has-pill="true"
                onClick={(e) =>
                  onSetPreference(mode.id, {
                    trigger: e.currentTarget,
                  })
                }
                className="!px-2 !py-1 !min-h-[28px] !text-[11.5px] w-full"
              >
                {active && (
                  <m.span
                    layoutId="profile-theme-pill"
                    transition={SPRING_NAV_GLIDE}
                    className="ui-segmented-pill"
                  />
                )}
                <ModeIcon className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">{mode.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-1 space-y-1">
        <button
          type="button"
          onClick={() => {
            onClose();
            onSwitchProfile();
          }}
          className="w-full flex items-center justify-between px-3 py-2 rounded-[10px] text-[13px] font-medium text-content-neutral-700 hover:bg-surface-neutral-100 text-left cursor-pointer"
        >
          <span className="flex items-center gap-3">
            <UsersRound className="w-4 h-4 text-content-neutral-500" />
            Switch Profile
          </span>
          <span className="text-[11px] font-medium text-content-neutral-400">
            {profilesCount}/{maxProfiles}
          </span>
        </button>

        {activeProfile.hasPassword && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onLockProfile();
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-[10px] text-[13px] font-medium text-content-neutral-700 hover:bg-surface-neutral-100 text-left cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <Lock className="w-4 h-4 text-content-neutral-500" />
              Lock Profile
            </span>
          </button>
        )}

        {[
          { href: "/settings", label: "Settings", Icon: Settings },
          { href: "/trash", label: "Trash", Icon: Trash2 },
          { href: "/support", label: "Support & Docs", Icon: HelpCircle },
        ].map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            onClick={onClose}
            className={`flex items-center justify-between px-3 py-2 rounded-[10px] text-[13px] font-medium ${
              isNavActive(pathname, href)
                ? "bg-surface-neutral-100 text-content-neutral-950"
                : "text-content-neutral-700 hover:bg-surface-neutral-100"
            }`}
          >
            <span className="flex items-center gap-3">
              <Icon className="w-4 h-4 text-content-neutral-500" />
              {label}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-content-neutral-400" />
          </Link>
        ))}

        <button
          type="button"
          onClick={() => {
            onClose();
            window.dispatchEvent(new CustomEvent("billflow:start-tour"));
          }}
          className="w-full flex items-center justify-between px-3 py-2 rounded-[10px] text-[13px] font-medium text-content-neutral-700 hover:bg-surface-neutral-100 text-left cursor-pointer"
        >
          <span className="flex items-center gap-3">
            <Compass className="w-4 h-4 text-content-neutral-500" />
            Interactive Tour
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            window.dispatchEvent(new CustomEvent("billflow:open-shortcuts"));
          }}
          className="w-full flex items-center justify-between px-3 py-2 rounded-[10px] text-[13px] font-medium text-content-neutral-700 hover:bg-surface-neutral-100 text-left cursor-pointer"
        >
          <span className="flex items-center gap-3">
            <Keyboard className="w-4 h-4 text-content-neutral-500" />
            Keyboard Shortcuts
          </span>
          <kbd className="text-[11px] font-mono text-content-neutral-400">
            {formatShortcut("Cmd+/", isMac)}
          </kbd>
        </button>
      </div>
    </MotionSurface>
  );
}
