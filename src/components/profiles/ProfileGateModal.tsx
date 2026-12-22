"use client";

import React, { useState, useEffect, useRef } from "react";
import { AnimatePresence, m } from "motion/react";
import {
  SPRING_MODAL_SHEET,
  EXIT_MODAL_SHEET,
} from "@/lib/motion";
import {
  X,
  ArrowLeft,
  SlidersHorizontal,
  Sparkles,
} from "@/components/icons";
import { useProfiles } from "@/context/ProfileContext";
import {
  PROFILE_ROLE_LIST,
  PROFILE_ROLE_PRESETS,
  type ProfileRole,
  type ProfileAvatar,
  type UserProfile,
} from "@/types/profiles";
import { PROFILE_ACCENT_STYLES } from "./ProfileAvatarTile";
import {
  GuidedProfileCreator,
  GUIDED_CREATE_STEPS,
  type GuidedProfileDraft,
} from "./GuidedProfileCreator";
import { ProfileEditorView } from "./ProfileEditorView";
import { ProfilePickerGrid } from "./ProfilePickerGrid";
import { ProfileUnlockView } from "./ProfileUnlockView";
import type { AccentPreference } from "@/lib/theme";
import type { Currency } from "@/types/billing";
import { useSettings } from "@/lib/data/DataProvider";

type InternalView = "select" | "unlock" | "guided" | "form";
type LockInputMode = "pin" | "alphanumeric";

export function ProfileGateModal() {
  const { modalMode, editingProfile, isLocked } = useProfiles();
  const syncKey = `${modalMode}:${editingProfile?.id ?? ""}:${isLocked ? "1" : "0"}`;
  return <ProfileGateModalInner key={syncKey} />;
}

function ProfileGateModalInner() {
  const {
    profiles,
    activeProfile,
    maxProfiles,
    isGateOpen,
    isLocked,
    modalMode,
    editingProfile,
    closeProfileGate,
    switchProfile,
    createProfile,
    updateProfile,
    deleteProfile,
  } = useProfiles();
  const { settings } = useSettings();

  const shouldStartSingleUnlock =
    modalMode !== "create" &&
    modalMode !== "manage" &&
    isLocked &&
    activeProfile.hasPassword &&
    profiles.length === 1;

  const [view, setView] = useState<InternalView>(() => {
    if (modalMode === "create") return "guided";
    if (modalMode === "manage" && editingProfile) return "form";
    if (shouldStartSingleUnlock) return "unlock";
    return "select";
  });
  const [isManageMode, setIsManageMode] = useState(
    () => modalMode === "manage" && !editingProfile,
  );
  const [hoveredAccent, setHoveredAccent] = useState<AccentPreference | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);

  // Unlock view state
  const [unlockTarget, setUnlockTarget] = useState<UserProfile | null>(() =>
    shouldStartSingleUnlock ? activeProfile : null,
  );
  const [unlockMode, setUnlockMode] = useState<LockInputMode>(() =>
    shouldStartSingleUnlock && activeProfile.lockType === "password"
      ? "alphanumeric"
      : "pin",
  );
  const [unlockPinDigits, setUnlockPinDigits] = useState<string[]>([
    "",
    "",
    "",
    "",
  ]);
  const [unlockPassword, setUnlockPassword] = useState("");
  const [showUnlockPassword, setShowUnlockPassword] = useState(false);
  const unlockPinRefs = useRef<Array<HTMLInputElement | null>>([
    null,
    null,
    null,
    null,
  ]);
  const unlockInputRef = useRef<HTMLInputElement | null>(null);

  // Create / Edit form state
  const [formTargetId, setFormTargetId] = useState<string | null>(() =>
    modalMode === "manage" && editingProfile ? editingProfile.id : null,
  );
  const [formName, setFormName] = useState("");
  const [formRole, setFormRole] = useState<ProfileRole>("software-engineering");
  const [formCustomRoleText, setFormCustomRoleText] = useState("");
  const [formAvatar, setFormAvatar] = useState<ProfileAvatar>("code");
  const [formPhotoData, setFormPhotoData] = useState<string | null>(null);
  const formPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [formAccent, setFormAccent] = useState<AccentPreference>("blue");
  const [formCurrency, setFormCurrency] = useState<Currency>("USD");
  const [formInvoicePrefix, setFormInvoicePrefix] = useState("SE-");

  // Passcode Lock state (supports 4-digit PIN or alphanumeric password)
  const [formEnablePassword, setFormEnablePassword] = useState(() =>
    modalMode === "manage" && editingProfile
      ? editingProfile.hasPassword
      : false,
  );
  const [formLockMode, setFormLockMode] = useState<LockInputMode>(() =>
    modalMode === "manage" &&
    editingProfile &&
    editingProfile.lockType === "password"
      ? "alphanumeric"
      : "pin",
  );
  const [formPinDigits, setFormPinDigits] = useState<string[]>([
    "",
    "",
    "",
    "",
  ]);
  const formPinRefs = useRef<Array<HTMLInputElement | null>>([
    null,
    null,
    null,
    null,
  ]);
  const [formCurrentPassword, setFormCurrentPassword] = useState("");
  const [formNewPassword, setFormNewPassword] = useState("");
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");

  // Guided step-by-step create state (default for 2nd/3rd/4th/5th profiles)
  const [guidedStepIndex, setGuidedStepIndex] = useState(0);
  const [guidedDraft, setGuidedDraft] = useState<GuidedProfileDraft>(() => {
    const usedRoles = new Set(profiles.map((p) => p.role));
    const nextPreset =
      PROFILE_ROLE_LIST.find((p) => !usedRoles.has(p.role)) ??
      PROFILE_ROLE_PRESETS["general"];
    return {
      name: "",
      avatar: modalMode === "create" ? nextPreset.avatar : "briefcase",
      accent: modalMode === "create" ? nextPreset.accent : "blue",
      photoData: null,
      company: "",
      email: "",
      currency:
        modalMode === "create"
          ? ((settings?.defaultCurrency as Currency) ||
              activeProfile.defaultCurrency ||
              "USD")
          : "USD",
      password: "",
    };
  });
  const [showSimpleSetupConfirm, setShowSimpleSetupConfirm] = useState(false);

  const startGuidedCreate = () => {
    const usedRoles = new Set(profiles.map((p) => p.role));
    const nextPreset =
      PROFILE_ROLE_LIST.find((p) => !usedRoles.has(p.role)) ??
      PROFILE_ROLE_PRESETS["general"];
    setErrorMsg(null);
    setFormTargetId(null);
    setShowSimpleSetupConfirm(false);
    setGuidedStepIndex(0);
    setGuidedDraft({
      name: "",
      avatar: nextPreset.avatar,
      accent: nextPreset.accent,
      photoData: null,
      company: "",
      email: "",
      currency:
        (settings?.defaultCurrency as Currency) ||
        activeProfile.defaultCurrency ||
        "USD",
      password: "",
    });
    setView("guided");
  };

  const confirmSwitchToSimpleSetup = () => {
    populateFormFromProfile(null);
    if (guidedDraft.name.trim()) {
      setFormName(guidedDraft.name);
    }
    setFormAvatar(guidedDraft.avatar);
    setFormPhotoData(guidedDraft.photoData);
    setFormAccent(guidedDraft.accent);
    setFormCurrency(guidedDraft.currency);
    if (guidedDraft.password) {
      setFormEnablePassword(true);
      if (/^\d{4}$/.test(guidedDraft.password)) {
        setFormLockMode("pin");
        setFormPinDigits(guidedDraft.password.split(""));
      } else {
        setFormLockMode("alphanumeric");
        setFormNewPassword(guidedDraft.password);
      }
    }
    setShowSimpleSetupConfirm(false);
    setView("form");
  };

  const switchBackToGuidedSetup = () => {
    const existingSecret = formEnablePassword
      ? formLockMode === "pin"
        ? formPinDigits.join("")
        : formNewPassword.trim()
      : "";
    setErrorMsg(null);
    setShowSimpleSetupConfirm(false);
    setGuidedStepIndex(0);
    setGuidedDraft((prev) => ({
      ...prev,
      name: formName,
      avatar: formAvatar,
      accent: formAccent,
      photoData: formPhotoData,
      currency: formCurrency,
      password: existingSecret,
    }));
    setView("guided");
  };

  const handleCompleteGuidedCreate = async (draft: GuidedProfileDraft) => {
    const trimmedName = draft.name.trim();
    const invoiceName = draft.company.trim() || trimmedName;
    setBusy(true);
    try {
      await createProfile({
        name: trimmedName,
        role: "general",
        subtitle: "",
        businessName: invoiceName,
        email: draft.email.trim(),
        avatar: draft.avatar,
        photoData: draft.photoData,
        accent: draft.accent,
        defaultCurrency: draft.currency,
        invoicePrefix: "INV-",
        password: draft.password || undefined,
        seedRoleCatalog: false,
      });
      setGuidedDraft((prev) => ({ ...prev, password: "" }));
      setView("select");
    } finally {
      setBusy(false);
    }
  };

  const populateFormFromProfile = (profile: UserProfile | null) => {
    setErrorMsg(null);
    setConfirmDelete(false);
    setDeletePassword("");
    setFormCurrentPassword("");
    setFormNewPassword("");
    setFormPinDigits(["", "", "", ""]);
    setShowFormPassword(false);

    if (profile) {
      setFormTargetId(profile.id);
      setFormEnablePassword(profile.hasPassword);
      setFormLockMode(profile.lockType === "password" ? "alphanumeric" : "pin");
    } else {
      const usedRoles = new Set(profiles.map((p) => p.role));
      const nextPreset =
        PROFILE_ROLE_LIST.find((p) => !usedRoles.has(p.role)) ??
        PROFILE_ROLE_PRESETS["ai-development"];

      setFormTargetId(null);
      setFormName(nextPreset.defaultName);
      setFormRole(nextPreset.role);
      setFormCustomRoleText(nextPreset.label);
      setFormAvatar(nextPreset.avatar);
      setFormPhotoData(null);
      setFormAccent(nextPreset.accent);
      setFormCurrency(
        (settings?.defaultCurrency as Currency) ||
          activeProfile.defaultCurrency ||
          "USD",
      );
      setFormInvoicePrefix(nextPreset.invoicePrefix);
      setFormEnablePassword(false);
      setFormLockMode("pin");
    }
  };

  useEffect(() => {
    if (view === "unlock") {
      const timer = setTimeout(() => {
        if (unlockMode === "pin") {
          unlockPinRefs.current[0]?.focus();
        } else {
          unlockInputRef.current?.focus();
        }
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [view, unlockMode]);

  useEffect(() => {
    if (!isGateOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLocked && !busy) {
        if (showSimpleSetupConfirm) {
          setShowSimpleSetupConfirm(false);
        } else if (view === "unlock" || view === "form" || view === "guided") {
          setView("select");
          setErrorMsg(null);
        } else {
          closeProfileGate();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isGateOpen, isLocked, busy, view, showSimpleSetupConfirm, closeProfileGate]);

  const openUnlockForProfile = (profile: UserProfile) => {
    setUnlockTarget(profile);
    setUnlockMode(profile.lockType === "password" ? "alphanumeric" : "pin");
    setUnlockPinDigits(["", "", "", ""]);
    setUnlockPassword("");
    setShowUnlockPassword(false);
    setView("unlock");
  };

  const handleTileClick = async (profile: UserProfile) => {
    setErrorMsg(null);
    if (isManageMode) {
      populateFormFromProfile(profile);
      setView("form");
      return;
    }

    if (profile.hasPassword) {
      openUnlockForProfile(profile);
      return;
    }

    try {
      setBusy(true);
      await switchProfile(profile.id);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not switch profile.",
      );
    } finally {
      setBusy(false);
    }
  };

  const submitUnlockPasscode = async (code: string) => {
    if (!unlockTarget) return;
    if (!code.trim()) {
      setErrorMsg("Enter your passcode to unlock this profile.");
      return;
    }
    try {
      setBusy(true);
      setErrorMsg(null);
      await switchProfile(unlockTarget.id, code);
      setUnlockPassword("");
      setUnlockPinDigits(["", "", "", ""]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Incorrect passcode. Try again.",
      );
      setShakeCount((c) => c + 1);
      if (unlockMode === "pin") {
        setUnlockPinDigits(["", "", "", ""]);
        setTimeout(() => unlockPinRefs.current[0]?.focus(), 40);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code =
      unlockMode === "pin" ? unlockPinDigits.join("") : unlockPassword;
    await submitUnlockPasscode(code);
  };

  const handleApplyRolePreset = (role: ProfileRole) => {
    const preset = PROFILE_ROLE_PRESETS[role];
    setFormRole(role);
    setFormName(preset.defaultName);
    setFormCustomRoleText(preset.label);
    setFormAvatar(preset.avatar);
    setFormAccent(preset.accent);
    setFormInvoicePrefix(preset.invoicePrefix);
  };

  const handleSaveProfileForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedName = formName.trim();
    if (!formTargetId && !trimmedName) {
      setErrorMsg("Profile name is required.");
      return;
    }

    const roleSubtitle =
      formCustomRoleText.trim() || PROFILE_ROLE_PRESETS[formRole].label;
    const existingProfile = formTargetId
      ? profiles.find((p) => p.id === formTargetId)
      : null;

    const resolvedNewSecret =
      formLockMode === "pin" ? formPinDigits.join("") : formNewPassword.trim();

    try {
      setBusy(true);
      if (!formTargetId) {
        if (formEnablePassword) {
          if (formLockMode === "pin" && !/^\d{4}$/.test(resolvedNewSecret)) {
            setErrorMsg("Enter all 4 numbers for your 4-digit PIN.");
            setBusy(false);
            return;
          }
          if (
            formLockMode === "alphanumeric" &&
            resolvedNewSecret.length < 4
          ) {
            setErrorMsg(
              "Passcode must be at least 4 characters (letters or numbers).",
            );
            setBusy(false);
            return;
          }
        }

        await createProfile({
          name: trimmedName,
          role: formRole,
          subtitle: roleSubtitle,
          ...(guidedDraft.company.trim()
            ? { businessName: guidedDraft.company.trim() }
            : {}),
          ...(guidedDraft.email.trim()
            ? { email: guidedDraft.email.trim() }
            : {}),
          avatar: formAvatar,
          photoData: formPhotoData,
          accent: formAccent,
          defaultCurrency: formCurrency,
          invoicePrefix: formInvoicePrefix.trim() || "INV-",
          password: formEnablePassword ? resolvedNewSecret : undefined,
          seedRoleCatalog: true,
        });
      } else {
        let passwordPatch: string | null | undefined = undefined;
        if (!formEnablePassword && existingProfile?.hasPassword) {
          if (!formCurrentPassword.trim()) {
            setErrorMsg(
              "Enter the current passcode to remove the profile lock.",
            );
            setBusy(false);
            return;
          }
          passwordPatch = null;
        } else if (formEnablePassword && resolvedNewSecret.length > 0) {
          if (formLockMode === "pin" && !/^\d{4}$/.test(resolvedNewSecret)) {
            setErrorMsg("Enter all 4 numbers for your new 4-digit PIN.");
            setBusy(false);
            return;
          }
          if (
            formLockMode === "alphanumeric" &&
            resolvedNewSecret.length < 4
          ) {
            setErrorMsg("New passcode must be at least 4 characters.");
            setBusy(false);
            return;
          }
          if (existingProfile?.hasPassword && !formCurrentPassword.trim()) {
            setErrorMsg("Enter your current passcode to set a new one.");
            setBusy(false);
            return;
          }
          passwordPatch = resolvedNewSecret;
        } else if (formEnablePassword && !existingProfile?.hasPassword) {
          setErrorMsg(
            formLockMode === "pin"
              ? "Enter a 4-digit PIN or turn off profile lock."
              : "Enter a passcode (at least 4 characters) or turn off profile lock.",
          );
          setBusy(false);
          return;
        }

        await updateProfile(formTargetId, {
          ...(passwordPatch !== undefined ? { password: passwordPatch } : {}),
          ...(existingProfile?.hasPassword && formCurrentPassword.trim()
            ? { currentPassword: formCurrentPassword }
            : {}),
        });
      }

      if (formTargetId && modalMode === "manage" && editingProfile) {
        closeProfileGate();
      } else {
        setView("select");
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save profile.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProfile = async () => {
    if (!formTargetId) return;
    const existingProfile = profiles.find((p) => p.id === formTargetId);
    if (existingProfile?.hasPassword && !deletePassword.trim()) {
      setErrorMsg("Enter this profile's passcode to confirm deletion.");
      return;
    }
    try {
      setBusy(true);
      setErrorMsg(null);
      await deleteProfile(formTargetId, deletePassword || undefined);
      setConfirmDelete(false);
      setView("select");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not delete profile.",
      );
    } finally {
      setBusy(false);
    }
  };

  const ambientAccent =
    view === "guided"
      ? guidedDraft.accent
      : view === "form"
        ? formAccent
        : view === "unlock" && unlockTarget
          ? unlockTarget.accent
          : hoveredAccent || activeProfile.accent;
  const ambientStyle =
    PROFILE_ACCENT_STYLES[ambientAccent] ?? PROFILE_ACCENT_STYLES.blue;

  if (!isGateOpen) return null;

  return (
        <m.div
          key="profile-gate-modal"
          role="dialog"
          aria-modal="true"
          aria-label="BillFlow Profiles"
          initial={{ opacity: 0, scale: 1.015 }}
          animate={{ opacity: 1, scale: 1, transition: SPRING_MODAL_SHEET }}
          exit={{ opacity: 0, scale: 0.985, transition: EXIT_MODAL_SHEET }}
          className="fixed inset-0 z-[120] flex flex-col overflow-y-auto select-none text-white app-no-drag"
          style={
            view === "guided"
              ? {
                  backgroundColor: "#0c1019",
                  backgroundImage:
                    "radial-gradient(ellipse at 50% 12%, #1b2943 0%, #0c1019 62%)",
                }
              : {
                  backgroundColor: "rgba(8, 9, 13, 0.985)",
                  backdropFilter: "blur(20px) saturate(140%)",
                  WebkitBackdropFilter: "blur(20px) saturate(140%)",
                }
          }
        >
          {/* Subtle Ambient Radial Glow that responds to active/hovered profile */}
          {view !== "guided" && (
            <div
              className="pointer-events-none fixed inset-0 transition-all duration-500"
              style={{
                background: `radial-gradient(650px circle at 50% 28%, ${ambientStyle.glow}, transparent 72%)`,
                opacity: 0.45,
              }}
            />
          )}

          {/* Minimal Top Bar (pt-12 clears both macOS traffic lights and Windows 40px titleBarOverlay) */}
          <div className="relative z-30 w-full max-w-6xl mx-auto px-6 sm:px-10 pt-12 pb-4 flex items-center justify-between gap-4 shrink-0 app-no-drag">
        <div className="flex items-center gap-3 app-no-drag">
          {view !== "select" && (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setShowSimpleSetupConfirm(false);
                setView("select");
              }}
              className="app-no-drag inline-flex items-center gap-2 text-sm font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 pointer-events-none" />
              Back to Profiles
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 app-no-drag">
          {view === "guided" && (
            <>
              <div className="hidden sm:flex items-center gap-3 text-xs font-medium text-slate-300 mr-1">
                <span>
                  Step {guidedStepIndex + 1} of {GUIDED_CREATE_STEPS.length}
                </span>
                <progress
                  className="h-1.5 w-20 appearance-none overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-white/20 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-sky-300"
                  aria-label="Setup progress"
                  value={guidedStepIndex + 1}
                  max={GUIDED_CREATE_STEPS.length}
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowSimpleSetupConfirm(true)}
                className="app-no-drag inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] hover:bg-white/[0.14] hover:border-white/40 px-3 py-1 text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-sky-200 pointer-events-none" />
                Simple Setup
              </button>
            </>
          )}
          {view === "form" && !formTargetId && (
            <button
              type="button"
              disabled={busy}
              onClick={switchBackToGuidedSetup}
              className="app-no-drag inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] hover:bg-white/[0.12] hover:border-white/35 px-3 py-1 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-300 pointer-events-none" />
              Guided Setup
            </button>
          )}
          {(!isLocked || view !== "select") && (
            <button
              type="button"
              onClick={() => {
                if (isLocked && view !== "select") {
                  setErrorMsg(null);
                  setShowSimpleSetupConfirm(false);
                  setView("select");
                  return;
                }
                setShowSimpleSetupConfirm(false);
                closeProfileGate();
              }}
              aria-label="Close profile screen"
              className="app-no-drag w-9 h-9 rounded-full flex items-center justify-center text-zinc-400 hover:text-white bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4 pointer-events-none" />
            </button>
          )}
        </div>
      </div>

      {/* =====================================================================
          VIEW 1: AUTHENTIC NETFLIX PROFILE SWITCHER
         ===================================================================== */}
      <div className="relative z-10 flex-1 w-full overflow-y-auto">
      <AnimatePresence initial={false}>
      {view === "select" && (
        <ProfilePickerGrid
          profiles={profiles}
          activeProfile={activeProfile}
          maxProfiles={maxProfiles}
          isLocked={isLocked}
          isManageMode={isManageMode}
          busy={busy}
          errorMsg={errorMsg}
          onHoverAccent={setHoveredAccent}
          onTileClick={handleTileClick}
          onStartCreate={startGuidedCreate}
          onToggleManage={() => setIsManageMode((prev) => !prev)}
        />
      )}

      {view === "unlock" && unlockTarget && (
        <ProfileUnlockView
          unlockTarget={unlockTarget}
          unlockMode={unlockMode}
          unlockPinDigits={unlockPinDigits}
          unlockPinRefs={unlockPinRefs}
          unlockPassword={unlockPassword}
          unlockInputRef={unlockInputRef}
          showUnlockPassword={showUnlockPassword}
          shakeCount={shakeCount}
          errorMsg={errorMsg}
          busy={busy}
          onSubmit={handleUnlockFormSubmit}
          onPinChange={(next) => {
            setUnlockPinDigits(next);
            if (errorMsg) setErrorMsg(null);
          }}
          onPinComplete={submitUnlockPasscode}
          onPasswordChange={(val) => {
            setUnlockPassword(val);
            if (errorMsg) setErrorMsg(null);
          }}
          onToggleShowPassword={() => setShowUnlockPassword((prev) => !prev)}
          onToggleMode={() => {
            setErrorMsg(null);
            setUnlockMode((prev) => (prev === "pin" ? "alphanumeric" : "pin"));
          }}
        />
      )}

      {/* =====================================================================
          VIEW 2.5: GUIDED STEP-BY-STEP PROFILE SETUP (DEFAULT FOR NEW PROFILES)
         ===================================================================== */}
      {view === "guided" && (
        <m.div
          key="view-guided"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0, transition: SPRING_MODAL_SHEET }}
          exit={{ opacity: 0, y: -8, transition: EXIT_MODAL_SHEET }}
          className="absolute inset-0 min-h-full flex flex-col"
        >
          <GuidedProfileCreator
            draft={guidedDraft}
            onDraftChange={setGuidedDraft}
            stepIndex={guidedStepIndex}
            onStepIndexChange={setGuidedStepIndex}
            busy={busy}
            onCancel={() => {
              setErrorMsg(null);
              setShowSimpleSetupConfirm(false);
              setView("select");
            }}
            onCreate={handleCompleteGuidedCreate}
          />
        </m.div>
      )}

      {/* =====================================================================
          VIEW 3: SIMPLE SETUP (ALL-IN-ONE PROFILE CREATOR) / ACCESS EDITOR
         ===================================================================== */}
      {view === "form" && (
        <ProfileEditorView
          profiles={profiles}
          formTargetId={formTargetId}
          formName={formName}
          setFormName={setFormName}
          formCustomRoleText={formCustomRoleText}
          setFormCustomRoleText={setFormCustomRoleText}
          formRole={formRole}
          formCurrency={formCurrency}
          setFormCurrency={setFormCurrency}
          formInvoicePrefix={formInvoicePrefix}
          setFormInvoicePrefix={setFormInvoicePrefix}
          formAvatar={formAvatar}
          setFormAvatar={setFormAvatar}
          formPhotoData={formPhotoData}
          setFormPhotoData={setFormPhotoData}
          formAccent={formAccent}
          setFormAccent={setFormAccent}
          formPhotoInputRef={formPhotoInputRef}
          formEnablePassword={formEnablePassword}
          setFormEnablePassword={setFormEnablePassword}
          formLockMode={formLockMode}
          setFormLockMode={setFormLockMode}
          formPinDigits={formPinDigits}
          setFormPinDigits={setFormPinDigits}
          formPinRefs={formPinRefs}
          formCurrentPassword={formCurrentPassword}
          setFormCurrentPassword={setFormCurrentPassword}
          formNewPassword={formNewPassword}
          setFormNewPassword={setFormNewPassword}
          showFormPassword={showFormPassword}
          setShowFormPassword={setShowFormPassword}
          confirmDelete={confirmDelete}
          setConfirmDelete={setConfirmDelete}
          deletePassword={deletePassword}
          setDeletePassword={setDeletePassword}
          errorMsg={errorMsg}
          setErrorMsg={setErrorMsg}
          busy={busy}
          onApplyRolePreset={handleApplyRolePreset}
          onSubmit={handleSaveProfileForm}
          onCancel={() => {
            setErrorMsg(null);
            if (formTargetId && modalMode === "manage" && editingProfile) {
              closeProfileGate();
            } else {
              setView("select");
            }
          }}
          onDeleteProfile={handleDeleteProfile}
        />
      )}

      </AnimatePresence>
      </div>

      {/* Confirmation Pop-up: Switch from Guided Setup to Simple Setup */}
      <AnimatePresence>
        {showSimpleSetupConfirm && (
          <m.div
            key="simple-setup-confirm-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setShowSimpleSetupConfirm(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm px-4"
          >
            <m.div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="simple-setup-confirm-title"
              aria-describedby="simple-setup-confirm-desc"
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{
                opacity: 1,
                scale: 1,
                y: 0,
                transition: SPRING_MODAL_SHEET,
              }}
              exit={{
                opacity: 0,
                scale: 0.96,
                y: 6,
                transition: EXIT_MODAL_SHEET,
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-white/15 bg-[#121726] p-6 shadow-2xl text-left"
            >
              <div className="flex items-start gap-4">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-sky-300/25 bg-sky-400/10 text-sky-200">
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="simple-setup-confirm-title"
                    className="text-lg font-semibold text-white"
                  >
                    Switch to Simple Setup?
                  </h2>
                  <p
                    id="simple-setup-confirm-desc"
                    className="mt-1 text-sm leading-6 text-slate-300"
                  >
                    Simple Setup shows all profile options on one screen instead
                    of the step-by-step walkthrough. Any details you’ve entered
                    so far will carry over.
                  </p>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowSimpleSetupConfirm(false)}
                  className="inline-flex min-h-10 items-center justify-center rounded-xl border border-white/20 px-4 text-sm font-medium text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={confirmSwitchToSimpleSetup}
                  className="inline-flex min-h-10 items-center justify-center rounded-xl bg-white px-4 text-sm font-semibold text-slate-950 hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Yes, switch to Simple Setup
                </button>
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
        </m.div>
  );
}
