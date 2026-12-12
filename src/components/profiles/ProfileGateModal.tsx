"use client";

import React, { useState, useEffect, useRef } from "react";
import { AnimatePresence, m } from "motion/react";
import { IconCrossfade } from "@/components/ui/MotionSurface";
import {
  SPRING_MODAL_SHEET,
  EXIT_MODAL_SHEET,
  SPRING_NAV_GLIDE,
  SPRING_LIQUID_BUTTON,
  KEYFRAME_ERROR_SHAKE,
  listRowTransition,
  detailSettleTransition,
} from "@/lib/motion";
import {
  Plus,
  Lock,
  Eye,
  EyeOff,
  Check,
  X,
  ArrowLeft,
  Trash2,
  KeyRound,
  Hash,
  Type,
  Upload,
  SlidersHorizontal,
  Sparkles,
} from "@/components/icons";
import { readLocalImage } from "@/components/ui/ImageUpload";
import { useProfiles } from "@/context/ProfileContext";
import {
  PROFILE_ROLE_LIST,
  PROFILE_ROLE_PRESETS,
  type ProfileRole,
  type ProfileAvatar,
  type UserProfile,
} from "@/types/profiles";
import {
  ProfileAvatarTile,
  PROFILE_ACCENT_STYLES,
  PROFILE_AVATAR_ICONS,
} from "./ProfileAvatarTile";
import {
  GuidedProfileCreator,
  GUIDED_CREATE_STEPS,
  type GuidedProfileDraft,
} from "./GuidedProfileCreator";
import type { AccentPreference } from "@/lib/theme";
import type { Currency } from "@/types/billing";
import { useSettings } from "@/lib/data/DataProvider";

type InternalView = "select" | "unlock" | "guided" | "form";
type LockInputMode = "pin" | "alphanumeric";

const ACCENT_OPTIONS: AccentPreference[] = [
  "blue",
  "purple",
  "emerald",
  "rose",
  "amber",
  "indigo",
];

const AVATAR_OPTIONS: ProfileAvatar[] = [
  "code",
  "cpu",
  "terminal",
  "compass",
  "layers",
  "briefcase",
  "globe",
  "shield",
];

const CURRENCY_OPTIONS: Currency[] = ["USD", "LKR", "EUR", "GBP", "CAD"];

export function ProfileGateModal() {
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

  const [view, setView] = useState<InternalView>("select");
  const [isManageMode, setIsManageMode] = useState(false);
  const [hoveredAccent, setHoveredAccent] = useState<AccentPreference | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);

  // Unlock view state
  const [unlockTarget, setUnlockTarget] = useState<UserProfile | null>(null);
  const [unlockMode, setUnlockMode] = useState<LockInputMode>("pin");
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
  const [formTargetId, setFormTargetId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formRole, setFormRole] = useState<ProfileRole>("software-engineering");
  const [formCustomRoleText, setFormCustomRoleText] = useState("");
  const [formAvatar, setFormAvatar] = useState<ProfileAvatar>("code");
  const [formPhotoData, setFormPhotoData] = useState<string | null>(null);
  const formPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [formAccent, setFormAccent] = useState<AccentPreference>("blue");
  const [formCurrency, setFormCurrency] = useState<Currency>("USD");
  const [formInvoicePrefix, setFormInvoicePrefix] = useState("SE-");
  const [formSeedCatalog, setFormSeedCatalog] = useState(true);

  // Passcode Lock state (supports 4-digit PIN or alphanumeric password)
  const [formEnablePassword, setFormEnablePassword] = useState(false);
  const [formLockMode, setFormLockMode] = useState<LockInputMode>("pin");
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
  const [guidedDraft, setGuidedDraft] = useState<GuidedProfileDraft>({
    name: "",
    avatar: "briefcase",
    accent: "blue",
    photoData: null,
    company: "",
    email: "",
    currency: "USD",
    password: "",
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
      setFormSeedCatalog(true);
      setFormEnablePassword(false);
      setFormLockMode("pin");
    }
  };

  // Sync modalMode when modal opens or mode changes
  const syncSignature = `${isGateOpen}:${modalMode}:${editingProfile?.id ?? ""}:${isLocked}`;
  const [prevSyncSignature, setPrevSyncSignature] = useState("");
  if (syncSignature !== prevSyncSignature) {
    setPrevSyncSignature(syncSignature);
    if (isGateOpen) {
      setErrorMsg(null);
      setBusy(false);

      if (modalMode === "create") {
        startGuidedCreate();
      } else if (modalMode === "manage") {
        if (editingProfile) {
          populateFormFromProfile(editingProfile);
          setView("form");
        } else {
          setIsManageMode(true);
          setView("select");
        }
      } else {
        setIsManageMode(false);
        if (isLocked && activeProfile.hasPassword && profiles.length === 1) {
          setUnlockTarget(activeProfile);
          setUnlockMode(
            activeProfile.lockType === "password" ? "alphanumeric" : "pin",
          );
          setUnlockPinDigits(["", "", "", ""]);
          setUnlockPassword("");
          setView("unlock");
        } else {
          setView("select");
        }
      }
    }
  }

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

  const handleUnlockPinDigitChange = (index: number, rawValue: string) => {
    const digit = rawValue.replace(/\D/g, "").slice(-1);
    const nextDigits = [...unlockPinDigits];
    nextDigits[index] = digit;
    setUnlockPinDigits(nextDigits);
    if (errorMsg) setErrorMsg(null);

    if (digit && index < 3) {
      unlockPinRefs.current[index + 1]?.focus();
    }

    if (digit && index === 3 && nextDigits.every((d) => d.length === 1)) {
      void submitUnlockPasscode(nextDigits.join(""));
    }
  };

  const handleUnlockPinKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === "Backspace" && !unlockPinDigits[index] && index > 0) {
      unlockPinRefs.current[index - 1]?.focus();
    }
  };

  const handleFormPinDigitChange = (index: number, rawValue: string) => {
    const digit = rawValue.replace(/\D/g, "").slice(-1);
    const nextDigits = [...formPinDigits];
    nextDigits[index] = digit;
    setFormPinDigits(nextDigits);
    if (errorMsg) setErrorMsg(null);

    if (digit && index < 3) {
      formPinRefs.current[index + 1]?.focus();
    }
  };

  const handleFormPinKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === "Backspace" && !formPinDigits[index] && index > 0) {
      formPinRefs.current[index - 1]?.focus();
    }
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
          seedRoleCatalog: formSeedCatalog,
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

  return (
    <AnimatePresence initial={false}>
      {isGateOpen && (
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
                className="app-no-drag inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] hover:bg-white/[0.14] hover:border-white/40 px-3.5 py-1.5 text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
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
              className="app-no-drag inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] hover:bg-white/[0.12] hover:border-white/35 px-3.5 py-1.5 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer"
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
            <div className="mb-8 px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-medium">
              {errorMsg}
            </div>
          )}

          {/* Netflix Horizontal Profile Row */}
          <div className="flex flex-wrap items-start justify-center gap-6 sm:gap-9 max-w-5xl mb-12 sm:mb-16">
            {profiles.map((profile, idx) => {
              const isCurrent = profile.id === activeProfile.id;
              return (
                <m.button
                  key={profile.id}
                  type="button"
                  disabled={busy}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={listRowTransition(idx)}
                  onMouseEnter={() => setHoveredAccent(profile.accent)}
                  onMouseLeave={() => setHoveredAccent(null)}
                  onClick={() => void handleTileClick(profile)}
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

                  <span className="mt-3.5 text-sm sm:text-[16px] font-normal text-zinc-400 group-hover:text-white transition-colors truncate max-w-full">
                    {profile.name}
                  </span>

                  <span className="text-[11.5px] text-zinc-500 group-hover:text-zinc-400 transition-colors truncate max-w-full mt-0.5">
                    {profile.subtitle}
                  </span>

                  {/* Netflix-style centered padlock icon below locked profiles */}
                  <div className="h-5 flex items-center justify-center mt-1.5">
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

            {/* Netflix "Add Profile" Tile */}
            {profiles.length < maxProfiles && (
              <button
                type="button"
                disabled={busy}
                onClick={() => startGuidedCreate()}
                className="group flex flex-col items-center w-32 sm:w-36 focus:outline-none cursor-pointer"
              >
                <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-[16px] bg-white/[0.03] group-hover:bg-white/[0.12] border border-white/10 group-hover:border-white flex items-center justify-center transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]">
                  <div className="w-14 h-14 rounded-full bg-white/[0.06] group-hover:bg-white/20 flex items-center justify-center text-zinc-400 group-hover:text-white transition-colors">
                    <Plus className="w-8 h-8" strokeWidth={1.8} />
                  </div>
                </div>
                <span className="mt-3.5 text-sm sm:text-[16px] font-normal text-zinc-400 group-hover:text-white transition-colors">
                  Add Profile
                </span>
                <span className="text-[11.5px] text-zinc-600 mt-0.5">
                  {maxProfiles - profiles.length} left
                </span>
              </button>
            )}
          </div>

          {/* Iconic Netflix Bottom Action Button */}
          <div>
            <button
              type="button"
              onClick={() => setIsManageMode((prev) => !prev)}
              className={`px-7 py-2.5 text-xs sm:text-[13px] tracking-[0.18em] uppercase transition-all cursor-pointer ${
                isManageMode
                  ? "bg-white text-zinc-950 font-bold hover:bg-zinc-200 rounded-md"
                  : "bg-transparent border border-zinc-500/80 hover:border-white text-zinc-400 hover:text-white font-medium rounded-md"
              }`}
            >
              {isManageMode ? "Done" : "Manage access"}
            </button>
          </div>
        </m.div>
      )}

      {/* =====================================================================
          VIEW 2: NETFLIX PROFILE LOCK / PASSCODE UNLOCK STAGE
         ===================================================================== */}
      {view === "unlock" && unlockTarget && (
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
            transition={detailSettleTransition(0)}
            className="mt-4 text-xs font-medium uppercase tracking-[0.16em] text-zinc-400"
          >
            {unlockTarget.name} · {unlockTarget.subtitle}
          </m.div>

          <m.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={detailSettleTransition(1)}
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

          <form onSubmit={handleUnlockFormSubmit} className="w-full space-y-6">
            <m.div
              key={shakeCount}
              animate={shakeCount > 0 ? KEYFRAME_ERROR_SHAKE : undefined}
            >
              {unlockMode === "pin" ? (
                <div className="flex items-center justify-center gap-3.5">
                  {[0, 1, 2, 3].map((idx) => {
                    const hasDigit = Boolean(unlockPinDigits[idx]);
                    return (
                      <m.div
                        key={idx}
                        animate={
                          hasDigit ? { scale: [1, 1.07, 1] } : { scale: 1 }
                        }
                        transition={{ duration: 0.18 }}
                      >
                        <input
                          ref={(el) => {
                            unlockPinRefs.current[idx] = el;
                          }}
                          type="password"
                          inputMode="numeric"
                          maxLength={1}
                          value={unlockPinDigits[idx]}
                          onChange={(e) =>
                            handleUnlockPinDigitChange(idx, e.target.value)
                          }
                          onKeyDown={(e) => handleUnlockPinKeyDown(idx, e)}
                          aria-label={`PIN digit ${idx + 1}`}
                          className="w-14 h-16 sm:w-16 sm:h-18 rounded-xl bg-white/[0.05] border-2 border-white/20 focus:border-white focus:bg-white/[0.09] focus:shadow-[0_0_0_4px_rgba(255,255,255,0.14)] text-center text-2xl font-mono text-white outline-none transition-[border-color,background-color,box-shadow]"
                        />
                      </m.div>
                    );
                  })}
                </div>
              ) : (
                <div className="relative max-w-xs mx-auto">
                  <input
                    ref={unlockInputRef}
                    type={showUnlockPassword ? "text" : "password"}
                    value={unlockPassword}
                    onChange={(e) => {
                      setUnlockPassword(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Enter letters or numbers"
                    className="w-full h-12 pl-4 pr-11 rounded-xl bg-white/[0.06] border border-white/20 focus:border-white focus:shadow-[0_0_0_3.5px_rgba(255,255,255,0.14)] text-sm text-white placeholder:text-zinc-500 outline-none transition-[border-color,background-color,box-shadow]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowUnlockPassword((prev) => !prev)}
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
                  className="px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-medium max-w-xs mx-auto"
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
                  className="px-8 py-2.5 rounded-lg bg-white text-zinc-950 font-semibold text-xs uppercase tracking-[0.14em] hover:bg-zinc-200 transition-colors cursor-pointer"
                >
                  {busy ? "Unlocking..." : "Unlock Profile"}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setUnlockMode((prev) =>
                    prev === "pin" ? "alphanumeric" : "pin",
                  );
                }}
                className="text-xs text-zinc-400 hover:text-white underline underline-offset-4 cursor-pointer"
              >
                {unlockMode === "pin"
                  ? "Use alphanumeric password instead"
                  : "Use 4-digit PIN pad instead"}
              </button>
            </div>
          </form>
        </m.div>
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
              <p className="text-xs sm:text-sm text-zinc-400 mt-1.5">
                {formTargetId
                  ? profiles.find((profile) => profile.id === formTargetId)?.name
                  : "Create a workspace with its own clients, invoices, catalog, and ledger."}
              </p>
            </div>

            <form onSubmit={handleSaveProfileForm}>
              <div className={formTargetId ? undefined : "grid grid-cols-1 md:grid-cols-[210px_1fr] gap-8 items-start"}>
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
                    <div className="mt-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => formPhotoInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.12] cursor-pointer"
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

                  {/* Accent Swatches */}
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
                            {selected && (
                              <Check className="w-3.5 h-3.5 text-white" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Emblem Picker */}
                  <div className="w-full">
                    <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-400 mb-2">
                      Emblem
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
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
                {/* Right Column: Role Templates, Custom Role Input, & Passcode Lock */}
                <div className="space-y-5">
                  {!formTargetId && (
                    <>
                  {/* Optional Quick-Fill Templates */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                        Quick-Fill Role Templates (Optional)
                      </span>
                      <span className="text-[11px] text-zinc-500">
                        Click a preset or type your own below
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {PROFILE_ROLE_LIST.map((preset) => {
                        const active =
                          formRole === preset.role &&
                          formCustomRoleText === preset.label;
                        return (
                          <button
                            key={preset.role}
                            type="button"
                            onClick={() => handleApplyRolePreset(preset.role)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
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

                  {/* Profile Name & Custom Role Text Box */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="profile-gate-modal-profile-name" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Profile Name
                      </label>
                      <input id="profile-gate-modal-profile-name"
                        type="text"
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                        placeholder="e.g. Consulting or Lanka Studio"
                        maxLength={60}
                        className="w-full h-11 px-3.5 rounded-xl bg-white/[0.05] border border-white/15 focus:border-white text-sm text-white placeholder:text-zinc-500 outline-none transition-colors"
                      />
                    </div>
                    <div>
                      <label htmlFor="profile-role" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Role / Specialization (Type any role)
                      </label>
                      <input id="profile-role"
                        type="text"
                        value={formCustomRoleText}
                        onChange={(e) => setFormCustomRoleText(e.target.value)}
                        placeholder="e.g. AI Development, Technical Consulting..."
                        maxLength={80}
                        className="w-full h-11 px-3.5 rounded-xl bg-white/[0.05] border border-white/15 focus:border-white text-sm text-white placeholder:text-zinc-500 outline-none transition-colors"
                      />
                    </div>
                  </div>

                  {/* Currency & Invoice Prefix */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="profile-gate-modal-default-currency" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Default Currency
                      </label>
                      <select id="profile-gate-modal-default-currency"
                        value={formCurrency}
                        onChange={(e) =>
                          setFormCurrency(e.target.value as Currency)
                        }
                        className="w-full h-11 px-3.5 rounded-xl bg-[#12141C] border border-white/15 focus:border-white text-sm text-white outline-none transition-colors"
                      >
                        {CURRENCY_OPTIONS.map((curr) => (
                          <option key={curr} value={curr}>
                            {curr}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="profile-gate-modal-invoice-prefix" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Invoice Prefix
                      </label>
                      <input id="profile-gate-modal-invoice-prefix"
                        type="text"
                        value={formInvoicePrefix}
                        onChange={(e) => setFormInvoicePrefix(e.target.value)}
                        placeholder="SE-"
                        maxLength={12}
                        className="w-full h-11 px-3.5 rounded-xl bg-white/[0.05] border border-white/15 focus:border-white text-sm font-mono text-white outline-none transition-colors"
                      />
                    </div>
                  </div>

                    </>
                  )}

                  {/* Passcode Lock Card (4-Digit PIN OR Alphanumeric Password) */}
                  <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-4">
                    <label className="flex items-center justify-between cursor-pointer">
                      <div className="flex items-center gap-2.5">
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
                        onChange={(e) =>
                          setFormEnablePassword(e.target.checked)
                        }
                        className="w-4 h-4 accent-white rounded cursor-pointer"
                      />
                    </label>

                    {formTargetId &&
                      profiles.find((p) => p.id === formTargetId)
                        ?.hasPassword && (
                        <div>
                          <label htmlFor="profile-gate-modal-current-passcode" className="block text-[11px] font-medium text-zinc-400 mb-1">
                            Current Passcode
                          </label>
                          <input id="profile-gate-modal-current-passcode"
                            type={showFormPassword ? "text" : "password"}
                            value={formCurrentPassword}
                            onChange={(e) =>
                              setFormCurrentPassword(e.target.value)
                            }
                            placeholder="Enter current PIN or password"
                            className="w-full h-10 px-3.5 rounded-xl bg-black/40 border border-white/15 focus:border-white text-xs text-white outline-none"
                          />
                        </div>
                      )}

                    {formEnablePassword && (
                      <div className="space-y-3 pt-1">
                        {/* Mode Toggle: 4-Digit PIN vs Letters & Numbers */}
                        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/40 border border-white/10 relative">
                          <button
                            type="button"
                            onClick={() => setFormLockMode("pin")}
                            className={`relative isolate flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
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
                            className={`relative isolate flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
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
                            <span className="relative z-10">
                              Letters & Numbers
                            </span>
                          </button>
                        </div>

                        {formLockMode === "pin" ? (
                          <div>
                            <label htmlFor="profile-gate-modal-enter-4-numbers" className="block text-[11px] text-zinc-400 mb-2">
                              Enter 4 numbers
                            </label>
                            <div className="flex items-center gap-2.5">
                              {[0, 1, 2, 3].map((idx) => (
                                <input id="profile-gate-modal-enter-4-numbers"
                                  key={idx}
                                  ref={(el) => {
                                    formPinRefs.current[idx] = el;
                                  }}
                                  type="password"
                                  inputMode="numeric"
                                  maxLength={1}
                                  value={formPinDigits[idx]}
                                  onChange={(e) =>
                                    handleFormPinDigitChange(
                                      idx,
                                      e.target.value,
                                    )
                                  }
                                  onKeyDown={(e) =>
                                    handleFormPinKeyDown(idx, e)
                                  }
                                  placeholder="•"
                                  className="w-12 h-12 rounded-xl bg-black/50 border border-white/20 focus:border-white text-center text-lg font-mono text-white outline-none"
                                />
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="relative">
                            <input
                              type={showFormPassword ? "text" : "password"}
                              value={formNewPassword}
                              onChange={(e) =>
                                setFormNewPassword(e.target.value)
                              }
                              placeholder="Enter letters & numbers (min 4 chars)"
                              className="w-full h-10 pl-3.5 pr-10 rounded-xl bg-black/50 border border-white/20 focus:border-white text-xs text-white placeholder:text-zinc-500 outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setShowFormPassword((prev) => !prev)
                              }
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
                    <div className="px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-medium">
                      {errorMsg}
                    </div>
                  )}
                </div>
              </div>

              {/* Netflix-Style Editorial Footer Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4 mt-8 pt-6 border-t border-white/10">
                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-7 py-2.5 rounded-md bg-white hover:bg-zinc-200 disabled:opacity-50 text-zinc-950 font-bold text-xs sm:text-[13px] tracking-[0.14em] uppercase transition-colors cursor-pointer"
                  >
                    {busy ? "Saving..." : formTargetId ? "Save access settings" : "Create profile"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      if (formTargetId && modalMode === "manage" && editingProfile) {
                        closeProfileGate();
                      } else {
                        setView("select");
                      }
                    }}
                    className="px-6 py-2.5 rounded-md border border-zinc-500 hover:border-white text-zinc-400 hover:text-white font-medium text-xs sm:text-[13px] tracking-[0.14em] uppercase transition-colors cursor-pointer"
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
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md border border-zinc-700 hover:border-rose-500 text-zinc-400 hover:text-rose-400 text-xs font-medium tracking-[0.12em] uppercase transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Profile
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        {profiles.find((p) => p.id === formTargetId)
                          ?.hasPassword && (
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
                          onClick={() => void handleDeleteProfile()}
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
              <div className="flex items-start gap-3.5">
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
                    className="mt-1.5 text-sm leading-6 text-slate-300"
                  >
                    Simple Setup shows all profile options on one screen instead
                    of the step-by-step walkthrough. Any details you’ve entered
                    so far will carry over.
                  </p>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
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
      )}
    </AnimatePresence>
  );
}
