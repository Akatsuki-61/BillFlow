"use client";

import { m, useReducedMotion } from "motion/react";
import { Lock, Plus } from "@/components/icons";
import {
  EXIT_MODAL_SHEET,
  SPRING_MODAL_SHEET,
  listRowTransition,
} from "@/lib/motion";
import type { AccentPreference } from "@/lib/theme";
import type { UserProfile } from "@/types/profiles";
import { ProfileAvatarTile } from "./ProfileAvatarTile";

interface ProfilePickerGridProps {
  profiles: UserProfile[];
  activeProfile: UserProfile;
  maxProfiles: number;
  isLocked: boolean;
  isManageMode: boolean;
  busy: boolean;
  errorMsg: string | null;
  onHoverAccent: (accent: AccentPreference | null) => void;
  onTileClick: (profile: UserProfile) => void | Promise<void>;
  onStartCreate: () => void;
  onToggleManage: () => void;
}

export function ProfilePickerGrid({
  profiles,
  activeProfile,
  maxProfiles,
  isLocked,
  isManageMode,
  busy,
  errorMsg,
  onHoverAccent,
  onTileClick,
  onStartCreate,
  onToggleManage,
}: ProfilePickerGridProps) {
  const reducedMotion = useReducedMotion();

  return (
    <m.div
      key="view-select"
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: SPRING_MODAL_SHEET }}
      exit={{ opacity: 0, y: -8, scale: 0.98, transition: EXIT_MODAL_SHEET }}
      className="absolute inset-0 min-h-full flex flex-col items-center justify-center px-6 py-8 text-center"
    >
      <h1 className="text-3xl sm:text-5xl font-medium tracking-tight text-white mb-3">
        {isManageMode ? "Manage profile access" : "Who’s working?"}
      </h1>
      <p className="text-xs sm:text-sm text-zinc-400 mb-10 sm:mb-14">
        {isManageMode
          ? "Select a profile to change its passcode or delete it."
          : "Select your role workspace to load its isolated clients, invoices, and ledger."}
      </p>

      {errorMsg && (
        <div className="mb-8 px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-medium">
          {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap items-start justify-center gap-6 sm:gap-9 max-w-5xl mb-12 sm:mb-16">
        {profiles.map((profile, idx) => {
          const isCurrent = profile.id === activeProfile.id;
          return (
            <m.button
              data-motion-control="true"
              key={profile.id}
              type="button"
              disabled={busy}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={listRowTransition(idx, Boolean(reducedMotion))}
              onMouseEnter={() => onHoverAccent(profile.accent)}
              onMouseLeave={() => onHoverAccent(null)}
              onClick={() => void onTileClick(profile)}
              className="group flex flex-col items-center w-32 sm:w-36 focus:outline-none cursor-pointer"
            >
              <div className="transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]">
                <ProfileAvatarTile
                  avatar={profile.avatar}
                  photoData={profile.photoData}
                  accent={profile.accent}
                  size="xl"
                  hasPassword={profile.hasPassword}
                  isActive={isCurrent && !isLocked && !isManageMode}
                  isManageMode={isManageMode}
                  interactiveHover
                  layoutId={`profile-avatar-${profile.id}`}
                />
              </div>

              <span className="mt-4 text-sm sm:text-[16px] font-normal text-zinc-400 group-hover:text-white transition-colors truncate max-w-full">
                {profile.name}
              </span>

              <span className="text-[11.5px] text-zinc-500 group-hover:text-zinc-400 transition-colors truncate max-w-full mt-1">
                {profile.subtitle}
              </span>

              <div className="h-5 flex items-center justify-center mt-1">
                {profile.hasPassword ? (
                  <Lock
                    className="w-3.5 h-3.5 text-zinc-500 group-hover:text-zinc-300 transition-colors"
                    strokeWidth={2}
                  />
                ) : isCurrent && !isLocked ? (
                  <span className="text-[10px] font-medium uppercase tracking-widest text-emerald-400/90">
                    Active
                  </span>
                ) : null}
              </div>
            </m.button>
          );
        })}

        {profiles.length < maxProfiles && (
          <button
            type="button"
            disabled={busy}
            onClick={onStartCreate}
            className="group flex flex-col items-center w-32 sm:w-36 focus:outline-none cursor-pointer"
          >
            <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-[16px] bg-white/[0.03] group-hover:bg-white/[0.12] border border-white/10 group-hover:border-white flex items-center justify-center transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]">
              <div className="w-14 h-14 rounded-full bg-white/[0.06] group-hover:bg-white/20 flex items-center justify-center text-zinc-400 group-hover:text-white transition-colors">
                <Plus className="w-8 h-8" strokeWidth={1.8} />
              </div>
            </div>
            <span className="mt-4 text-sm sm:text-[16px] font-normal text-zinc-400 group-hover:text-white transition-colors">
              Add Profile
            </span>
            <span className="text-[11.5px] text-zinc-600 mt-1">
              {maxProfiles - profiles.length} left
            </span>
          </button>
        )}
      </div>

      <div>
        <button
          type="button"
          onClick={onToggleManage}
          className={`px-7 py-2 text-xs sm:text-[13px] tracking-[0.18em] uppercase transition-all cursor-pointer ${
            isManageMode
              ? "bg-white text-zinc-950 font-bold hover:bg-zinc-200 rounded-md"
              : "bg-transparent border border-zinc-500/80 hover:border-white text-zinc-400 hover:text-white font-medium rounded-md"
          }`}
        >
          {isManageMode ? "Done" : "Manage access"}
        </button>
      </div>
    </m.div>
  );
}
