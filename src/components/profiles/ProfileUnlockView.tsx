"use client";

import type { FormEvent, RefObject } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Eye, EyeOff } from "@/components/icons";
import { IconCrossfade } from "@/components/ui/MotionSurface";
import {
  EXIT_MODAL_SHEET,
  KEYFRAME_ERROR_SHAKE,
  SPRING_LIQUID_BUTTON,
  SPRING_MODAL_SHEET,
  detailSettleTransition,
} from "@/lib/motion";
import type { UserProfile } from "@/types/profiles";
import { ProfileAvatarTile } from "./ProfileAvatarTile";
import { PinCodeInput } from "./ProfileStepFields";

interface ProfileUnlockViewProps {
  unlockTarget: UserProfile;
  unlockMode: "pin" | "alphanumeric";
  unlockPinDigits: string[];
  unlockPinRefs: RefObject<(HTMLInputElement | null)[]>;
  unlockPassword: string;
  unlockInputRef: RefObject<HTMLInputElement | null>;
  showUnlockPassword: boolean;
  shakeCount: number;
  errorMsg: string | null;
  busy: boolean;
  onSubmit: (e: FormEvent) => void;
  onPinChange: (next: string[]) => void;
  onPinComplete: (pin: string) => void | Promise<void>;
  onPasswordChange: (value: string) => void;
  onToggleShowPassword: () => void;
  onToggleMode: () => void;
}

export function ProfileUnlockView({
  unlockTarget,
  unlockMode,
  unlockPinDigits,
  unlockPinRefs,
  unlockPassword,
  unlockInputRef,
  showUnlockPassword,
  shakeCount,
  errorMsg,
  busy,
  onSubmit,
  onPinChange,
  onPinComplete,
  onPasswordChange,
  onToggleShowPassword,
  onToggleMode,
}: ProfileUnlockViewProps) {
  const reducedMotion = useReducedMotion();

  return (
    <m.div
      key="view-unlock"
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: SPRING_MODAL_SHEET }}
      exit={{ opacity: 0, y: -8, scale: 0.98, transition: EXIT_MODAL_SHEET }}
      className="absolute inset-0 min-h-full flex flex-col items-center justify-center px-6 py-8 text-center max-w-lg mx-auto w-full"
    >
      <ProfileAvatarTile
        avatar={unlockTarget.avatar}
        photoData={unlockTarget.photoData}
        accent={unlockTarget.accent}
        size="lg"
        hasPassword
        layoutId={`profile-avatar-${unlockTarget.id}`}
      />

      <m.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={detailSettleTransition(0, Boolean(reducedMotion))}
        className="mt-4 text-xs font-medium uppercase tracking-[0.16em] text-zinc-400"
      >
        {unlockTarget.name} · {unlockTarget.subtitle}
      </m.div>

      <m.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={detailSettleTransition(1, Boolean(reducedMotion))}
      >
        <h2 className="text-2xl sm:text-3xl font-medium text-white mt-3 mb-2">
          Profile Lock is currently on.
        </h2>
        <p className="text-sm text-zinc-400 mb-8">
          {unlockMode === "pin"
            ? "Enter your 4-digit PIN to access this workspace."
            : "Enter your passcode to access this workspace."}
        </p>
      </m.div>

      <form onSubmit={onSubmit} className="w-full space-y-6">
        <m.div
          key={shakeCount}
          animate={shakeCount > 0 ? KEYFRAME_ERROR_SHAKE : undefined}
        >
          {unlockMode === "pin" ? (
            <PinCodeInput
              variant="unlock"
              digits={unlockPinDigits}
              inputRefs={unlockPinRefs}
              onChange={onPinChange}
              onComplete={(pin) => void onPinComplete(pin)}
            />
          ) : (
            <div className="relative max-w-xs mx-auto">
              <input
                ref={unlockInputRef}
                type={showUnlockPassword ? "text" : "password"}
                value={unlockPassword}
                onChange={(e) => onPasswordChange(e.target.value)}
                placeholder="Enter letters or numbers"
                className="w-full h-12 pl-4 pr-11 rounded-xl bg-white/[0.06] border border-white/20 focus:border-white focus:shadow-[0_0_0_3.5px_rgba(255,255,255,0.14)] text-sm text-white placeholder:text-zinc-500 outline-none transition-[border-color,background-color,box-shadow]"
              />
              <button
                type="button"
                onClick={onToggleShowPassword}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
              >
                <IconCrossfade
                  iconKey={showUnlockPassword ? "hide" : "show"}
                  className="w-4 h-4"
                >
                  {showUnlockPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </IconCrossfade>
              </button>
            </div>
          )}
        </m.div>

        <AnimatePresence initial={false}>
          {errorMsg && (
            <m.div
              initial={{ opacity: 0, y: -6, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.95 }}
              transition={SPRING_LIQUID_BUTTON}
              className="px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-medium max-w-xs mx-auto"
            >
              {errorMsg}
            </m.div>
          )}
        </AnimatePresence>

        <div className="flex flex-col items-center gap-3 pt-2">
          {unlockMode === "alphanumeric" && (
            <button
              type="submit"
              disabled={busy}
              className="px-8 py-2 rounded-lg bg-white text-zinc-950 font-semibold text-xs uppercase tracking-[0.14em] hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              {busy ? "Unlocking..." : "Unlock Profile"}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMode}
            className="text-xs text-zinc-400 hover:text-white underline underline-offset-4 cursor-pointer"
          >
            {unlockMode === "pin"
              ? "Use alphanumeric password instead"
              : "Use 4-digit PIN pad instead"}
          </button>
        </div>
      </form>
    </m.div>
  );
}
