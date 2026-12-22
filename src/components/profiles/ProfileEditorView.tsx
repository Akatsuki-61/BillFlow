"use client";

import type { FormEvent, RefObject } from "react";
import { m } from "motion/react";
import {
  Check,
  Eye,
  EyeOff,
  Hash,
  KeyRound,
  Trash2,
  Type,
  Upload,
} from "@/components/icons";
import { IconCrossfade } from "@/components/ui/MotionSurface";
import { readLocalImage } from "@/components/ui/ImageUpload";
import {
  EXIT_MODAL_SHEET,
  SPRING_MODAL_SHEET,
  SPRING_NAV_GLIDE,
} from "@/lib/motion";
import { CURRENCY_CODES } from "@/lib/options";
import type { AccentPreference } from "@/lib/theme";
import type { Currency } from "@/types/billing";
import {
  PROFILE_ROLE_LIST,
  type ProfileAvatar,
  type ProfileRole,
  type UserProfile,
} from "@/types/profiles";
import {
  PROFILE_ACCENT_STYLES,
  PROFILE_AVATAR_ICONS,
  ProfileAvatarTile,
} from "./ProfileAvatarTile";
import { PinCodeInput } from "./ProfileStepFields";

const ACCENT_OPTIONS = Object.keys(PROFILE_ACCENT_STYLES) as AccentPreference[];
const AVATAR_OPTIONS = Object.keys(PROFILE_AVATAR_ICONS) as ProfileAvatar[];

interface ProfileEditorViewProps {
  profiles: UserProfile[];
  formTargetId: string | null;
  formName: string;
  setFormName: (v: string) => void;
  formCustomRoleText: string;
  setFormCustomRoleText: (v: string) => void;
  formRole: ProfileRole;
  formCurrency: Currency;
  setFormCurrency: (v: Currency) => void;
  formInvoicePrefix: string;
  setFormInvoicePrefix: (v: string) => void;
  formAvatar: ProfileAvatar;
  setFormAvatar: (v: ProfileAvatar) => void;
  formPhotoData: string | null;
  setFormPhotoData: (v: string | null) => void;
  formAccent: AccentPreference;
  setFormAccent: (v: AccentPreference) => void;
  formPhotoInputRef: RefObject<HTMLInputElement | null>;
  formEnablePassword: boolean;
  setFormEnablePassword: (v: boolean) => void;
  formLockMode: "pin" | "alphanumeric";
  setFormLockMode: (v: "pin" | "alphanumeric") => void;
  formPinDigits: string[];
  setFormPinDigits: (v: string[]) => void;
  formPinRefs: RefObject<(HTMLInputElement | null)[]>;
  formCurrentPassword: string;
  setFormCurrentPassword: (v: string) => void;
  formNewPassword: string;
  setFormNewPassword: (v: string) => void;
  showFormPassword: boolean;
  setShowFormPassword: (updater: (prev: boolean) => boolean) => void;
  confirmDelete: boolean;
  setConfirmDelete: (v: boolean) => void;
  deletePassword: string;
  setDeletePassword: (v: string) => void;
  errorMsg: string | null;
  setErrorMsg: (v: string | null) => void;
  busy: boolean;
  onApplyRolePreset: (role: ProfileRole) => void;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
  onDeleteProfile: () => void | Promise<void>;
}

export function ProfileEditorView({
  profiles,
  formTargetId,
  formName,
  setFormName,
  formCustomRoleText,
  setFormCustomRoleText,
  formRole,
  formCurrency,
  setFormCurrency,
  formInvoicePrefix,
  setFormInvoicePrefix,
  formAvatar,
  setFormAvatar,
  formPhotoData,
  setFormPhotoData,
  formAccent,
  setFormAccent,
  formPhotoInputRef,
  formEnablePassword,
  setFormEnablePassword,
  formLockMode,
  setFormLockMode,
  formPinDigits,
  setFormPinDigits,
  formPinRefs,
  formCurrentPassword,
  setFormCurrentPassword,
  formNewPassword,
  setFormNewPassword,
  showFormPassword,
  setShowFormPassword,
  confirmDelete,
  setConfirmDelete,
  deletePassword,
  setDeletePassword,
  errorMsg,
  setErrorMsg,
  busy,
  onApplyRolePreset,
  onSubmit,
  onCancel,
  onDeleteProfile,
}: ProfileEditorViewProps) {
  return (
    <m.div
      key="view-form"
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: SPRING_MODAL_SHEET }}
      exit={{ opacity: 0, y: -8, scale: 0.98, transition: EXIT_MODAL_SHEET }}
      className="absolute inset-0 min-h-full flex items-center justify-center px-6 py-6"
    >
      <div className={formTargetId ? "w-full max-w-md" : "w-full max-w-3xl"}>
        <div className="border-b border-white/10 pb-5 mb-7">
          <h1 className="text-2xl sm:text-4xl font-medium tracking-tight text-white">
            {formTargetId ? "Manage profile access" : "Add Profile"}
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            {formTargetId
              ? profiles.find((profile) => profile.id === formTargetId)?.name
              : "Create a workspace with its own clients, invoices, catalog, and ledger."}
          </p>
        </div>

        <form onSubmit={onSubmit}>
          <div
            className={
              formTargetId
                ? undefined
                : "grid grid-cols-1 md:grid-cols-[210px_1fr] gap-8 items-start"
            }
          >
            {!formTargetId && (
              <div className="flex flex-col items-center md:items-start space-y-5">
                <div className="flex flex-col items-center">
                  <ProfileAvatarTile
                    avatar={formAvatar}
                    photoData={formPhotoData}
                    accent={formAccent}
                    size="xl"
                    hasPassword={formEnablePassword}
                  />
                  <span className="mt-3 text-sm font-medium text-white truncate max-w-[160px]">
                    {formName.trim() || "Profile Name"}
                  </span>
                  <span className="text-xs text-zinc-400 truncate max-w-[160px]">
                    {formCustomRoleText.trim() || "Custom Role"}
                  </span>
                  <input
                    ref={formPhotoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      void readLocalImage(file, 360, 360)
                        .then((encoded) => {
                          setErrorMsg(null);
                          setFormPhotoData(encoded);
                        })
                        .catch((err) => {
                          setErrorMsg(
                            err instanceof Error
                              ? err.message
                              : "Could not load photo.",
                          );
                        });
                    }}
                  />
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => formPhotoInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.12] cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      {formPhotoData ? "Change photo" : "Upload photo"}
                    </button>
                    {formPhotoData && (
                      <button
                        type="button"
                        onClick={() => setFormPhotoData(null)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="w-full">
                  <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-400 mb-2">
                    Profile Color
                  </span>
                  <div className="flex items-center gap-2">
                    {ACCENT_OPTIONS.map((acc) => {
                      const st = PROFILE_ACCENT_STYLES[acc];
                      const selected = formAccent === acc;
                      return (
                        <button
                          key={acc}
                          type="button"
                          onClick={() => setFormAccent(acc)}
                          title={st.label}
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                            selected
                              ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#08090D]"
                              : "opacity-70 hover:opacity-100"
                          }`}
                          style={{ background: st.bg }}
                        >
                          {selected && <Check className="w-3.5 h-3.5 text-white" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="w-full">
                  <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-400 mb-2">
                    Emblem
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    {AVATAR_OPTIONS.map((av) => {
                      const IconComp = PROFILE_AVATAR_ICONS[av];
                      const selected = formAvatar === av;
                      return (
                        <button
                          key={av}
                          type="button"
                          onClick={() => {
                            setFormAvatar(av);
                            setFormPhotoData(null);
                          }}
                          className={`h-9 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
                            !formPhotoData && selected
                              ? "bg-white text-zinc-950 border-white"
                              : "bg-white/[0.04] text-zinc-400 border-white/10 hover:bg-white/[0.1] hover:text-white"
                          }`}
                        >
                          <IconComp className="w-4 h-4" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-5">
              {!formTargetId && (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                        Quick-Fill Role Templates (Optional)
                      </span>
                      <span className="text-[11px] text-zinc-500">
                        Click a preset or type your own below
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {PROFILE_ROLE_LIST.map((preset) => {
                        const active =
                          formRole === preset.role &&
                          formCustomRoleText === preset.label;
                        return (
                          <button
                            key={preset.role}
                            type="button"
                            onClick={() => onApplyRolePreset(preset.role)}
                            className={`px-3 py-1 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
                              active
                                ? "bg-white text-zinc-950 border-white"
                                : "bg-white/[0.04] border-white/10 text-zinc-300 hover:bg-white/[0.1] hover:text-white"
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="profile-gate-modal-profile-name" className="block text-xs font-medium text-zinc-300 mb-1">
                        Profile Name
                      </label>
                      <input
                        id="profile-gate-modal-profile-name"
                        type="text"
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                        placeholder="e.g. Consulting or Lanka Studio"
                        maxLength={60}
                        className="w-full h-11 px-3 rounded-xl bg-white/[0.05] border border-white/15 focus:border-white text-sm text-white placeholder:text-zinc-500 outline-none transition-colors"
                      />
                    </div>
                    <div>
                      <label htmlFor="profile-role" className="block text-xs font-medium text-zinc-300 mb-1">
                        Role / Specialization (Type any role)
                      </label>
                      <input
                        id="profile-role"
                        type="text"
                        value={formCustomRoleText}
                        onChange={(e) => setFormCustomRoleText(e.target.value)}
                        placeholder="e.g. AI Development, Technical Consulting..."
                        maxLength={80}
                        className="w-full h-11 px-3 rounded-xl bg-white/[0.05] border border-white/15 focus:border-white text-sm text-white placeholder:text-zinc-500 outline-none transition-colors"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="profile-gate-modal-default-currency" className="block text-xs font-medium text-zinc-300 mb-1">
                        Default Currency
                      </label>
                      <select
                        id="profile-gate-modal-default-currency"
                        value={formCurrency}
                        onChange={(e) =>
                          setFormCurrency(e.target.value as Currency)
                        }
                        className="w-full h-11 px-3 rounded-xl bg-[#12141C] border border-white/15 focus:border-white text-sm text-white outline-none transition-colors"
                      >
                        {CURRENCY_CODES.map((curr) => (
                          <option key={curr} value={curr}>
                            {curr}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="profile-gate-modal-invoice-prefix" className="block text-xs font-medium text-zinc-300 mb-1">
                        Invoice Prefix
                      </label>
                      <input
                        id="profile-gate-modal-invoice-prefix"
                        type="text"
                        value={formInvoicePrefix}
                        onChange={(e) => setFormInvoicePrefix(e.target.value)}
                        placeholder="SE-"
                        maxLength={12}
                        className="w-full h-11 px-3 rounded-xl bg-white/[0.05] border border-white/15 focus:border-white text-sm font-mono text-white outline-none transition-colors"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-4">
                <label className="flex items-center justify-between cursor-pointer">
                  <div className="flex items-center gap-3">
                    <KeyRound className="w-4 h-4 text-amber-400" />
                    <div>
                      <div className="text-xs font-semibold text-white">
                        Profile Passcode Lock
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Require a PIN or password to open this profile in BillFlow.
                        People with access to this computer account can still read the workspace files.
                        Use an encrypted backup to protect a copy you store elsewhere.
                      </div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={formEnablePassword}
                    onChange={(e) => setFormEnablePassword(e.target.checked)}
                    className="w-4 h-4 accent-white rounded cursor-pointer"
                  />
                </label>

                {formTargetId &&
                  profiles.find((p) => p.id === formTargetId)?.hasPassword && (
                    <div>
                      <label htmlFor="profile-gate-modal-current-passcode" className="block text-[11px] font-medium text-zinc-400 mb-1">
                        Current Passcode
                      </label>
                      <input
                        id="profile-gate-modal-current-passcode"
                        type={showFormPassword ? "text" : "password"}
                        value={formCurrentPassword}
                        onChange={(e) => setFormCurrentPassword(e.target.value)}
                        placeholder="Enter current PIN or password"
                        className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/15 focus:border-white text-xs text-white outline-none"
                      />
                    </div>
                  )}

                {formEnablePassword && (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-black/40 border border-white/10 relative">
                      <button
                        type="button"
                        onClick={() => setFormLockMode("pin")}
                        className={`relative isolate flex items-center justify-center gap-2 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          formLockMode === "pin"
                            ? "text-zinc-950"
                            : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        {formLockMode === "pin" && (
                          <m.span
                            layoutId="profile-lock-mode-pill"
                            transition={SPRING_NAV_GLIDE}
                            className="absolute inset-0 -z-10 rounded-lg bg-white"
                          />
                        )}
                        <Hash className="w-3.5 h-3.5 relative z-10" />
                        <span className="relative z-10">4-Digit PIN</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormLockMode("alphanumeric")}
                        className={`relative isolate flex items-center justify-center gap-2 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          formLockMode === "alphanumeric"
                            ? "text-zinc-950"
                            : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        {formLockMode === "alphanumeric" && (
                          <m.span
                            layoutId="profile-lock-mode-pill"
                            transition={SPRING_NAV_GLIDE}
                            className="absolute inset-0 -z-10 rounded-lg bg-white"
                          />
                        )}
                        <Type className="w-3.5 h-3.5 relative z-10" />
                        <span className="relative z-10">Letters & Numbers</span>
                      </button>
                    </div>

                    {formLockMode === "pin" ? (
                      <div>
                        <label htmlFor="profile-gate-modal-enter-4-numbers" className="block text-[11px] text-zinc-400 mb-2">
                          Enter 4 numbers
                        </label>
                        <PinCodeInput
                          variant="form"
                          firstInputId="profile-gate-modal-enter-4-numbers"
                          digits={formPinDigits}
                          inputRefs={formPinRefs}
                          onChange={(next) => {
                            setFormPinDigits(next);
                            if (errorMsg) setErrorMsg(null);
                          }}
                        />
                      </div>
                    ) : (
                      <div className="relative">
                        <input
                          type={showFormPassword ? "text" : "password"}
                          value={formNewPassword}
                          onChange={(e) => setFormNewPassword(e.target.value)}
                          placeholder="Enter letters & numbers (min 4 chars)"
                          className="w-full h-10 pl-3 pr-10 rounded-xl bg-black/50 border border-white/20 focus:border-white text-xs text-white placeholder:text-zinc-500 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowFormPassword((prev) => !prev)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                        >
                          <IconCrossfade
                            iconKey={showFormPassword ? "hide" : "show"}
                            className="w-3.5 h-3.5"
                          >
                            {showFormPassword ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </IconCrossfade>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-medium">
                  {errorMsg}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 mt-8 pt-6 border-t border-white/10">
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={busy}
                className="px-7 py-2 rounded-md bg-white hover:bg-zinc-200 disabled:opacity-50 text-zinc-950 font-bold text-xs sm:text-[13px] tracking-[0.14em] uppercase transition-colors cursor-pointer"
              >
                {busy
                  ? "Saving..."
                  : formTargetId
                    ? "Save access settings"
                    : "Create profile"}
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="px-6 py-2 rounded-md border border-zinc-500 hover:border-white text-zinc-400 hover:text-white font-medium text-xs sm:text-[13px] tracking-[0.14em] uppercase transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>

            {formTargetId && formTargetId !== "default" && (
              <div>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-zinc-700 hover:border-rose-500 text-zinc-400 hover:text-rose-400 text-xs font-medium tracking-[0.12em] uppercase transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Profile
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    {profiles.find((p) => p.id === formTargetId)?.hasPassword && (
                      <input
                        type="password"
                        value={deletePassword}
                        onChange={(e) => setDeletePassword(e.target.value)}
                        placeholder="Passcode"
                        className="h-9 px-3 rounded-md bg-black/50 border border-rose-500/50 text-xs text-white w-28 outline-none"
                      />
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onDeleteProfile()}
                      className="px-4 py-2 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold uppercase tracking-wider cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </form>
      </div>
    </m.div>
  );
}
