"use client";

import Image from "next/image";
import { useState } from "react";
import {
  AnimatePresence,
  m,
  useIsPresent,
  useReducedMotion,
} from "motion/react";
import { ArrowRight, Bell, CalendarDays, Plus } from "@/components/icons";
import { useProfiles } from "@/context/ProfileContext";
import { setNotificationDeliveryMode } from "@/lib/notifications";
import { useIsMac } from "@/lib/platform-shortcuts";
import type { AccentPreference } from "@/lib/theme";
import { PROFILE_ROLE_PRESETS, type ProfileAvatar } from "@/types/profiles";
import {
  GUIDED_CREATE_STEPS,
  ProfileStepFields,
  SETUP_HINT_STYLE,
  SETUP_PRIMARY_STYLE,
  SETUP_SECONDARY_STYLE,
  SETUP_TITLE_STYLE,
  StepPanel,
  type GuidedCreateStep,
  type GuidedProfileDraft,
  type GuidedQuestionCopy,
  type GuidedQuestionKey,
} from "./ProfileStepFields";

const steps = [...GUIDED_CREATE_STEPS, "permissions"] as const;
type Step = (typeof steps)[number] | "picker";

const ONBOARDING_FIELD_COPY: Record<GuidedQuestionKey, GuidedQuestionCopy> = {
  name: {
    question: "What’s your name?",
    hint: "This is the name you’ll see on your profile.",
    placeholder: "Kasun Wijesekera",
    autoComplete: "name",
    maxLength: 60,
  },
  company: {
    question: "Do you work under a company or studio name?",
    hint: "Optional. This name appears on invoices. You can also use your own name.",
    placeholder: "Colombo Digital Works",
    autoComplete: "organization",
    maxLength: 80,
  },
  email: {
    question: "What email should clients see on invoices?",
    hint: "Optional. You can add or change this later in Business profile.",
    placeholder: "kasun@colombodigital.lk",
    autoComplete: "email",
    maxLength: 120,
  },
};

const starterProfile = PROFILE_ROLE_PRESETS.general;

export function FirstRunOnboarding() {
  const {
    activeProfile,
    completeOnboarding,
    desktopSetup,
    finishSetup,
    refreshProfiles,
  } = useProfiles();
  const isMac = useIsMac();
  const isWindows =
    typeof window !== "undefined" && window.billflow?.platform === "win32";
  const reducedMotion = useReducedMotion();
  const isPresent = useIsPresent();
  const [draft, setDraft] = useState<GuidedProfileDraft>({
    name: "",
    avatar: starterProfile.avatar as ProfileAvatar,
    accent: starterProfile.accent as AccentPreference,
    photoData: null,
    company: "",
    email: "",
    currency: "USD",
    password: "",
  });
  const [step, setStep] = useState<Step>("picker");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordError, setPasswordError] = useState<{
    field: "password" | "passwordConfirmation";
    message: string;
  } | null>(null);
  const [direction, setDirection] = useState(1);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const current = desktopSetup?.permissionsPending ? "permissions" : step;
  const index = current === "picker" ? -1 : steps.indexOf(current);
  const invoiceName = draft.company.trim() || draft.name.trim();

  function go(next: Step, travel = 1) {
    setError("");
    setPasswordError(null);
    setShowPasswords(false);
    setDirection(travel);
    setStep(next);
  }

  function back() {
    go(steps[index - 1] ?? "picker", -1);
  }

  async function run(key: string, action: () => Promise<void>) {
    if (busy) return;
    setBusy(key);
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "BillFlow couldn’t complete the request.",
      );
    } finally {
      setBusy("");
    }
  }

  function saveProfile() {
    void run("profile", async () => {
      await completeOnboarding({
        studioName: invoiceName,
        email: draft.email.trim(),
        defaultCurrency: draft.currency,
        guidedSetup: true,
        profiles: [
          {
            name: draft.name.trim(),
            role: starterProfile.role,
            subtitle: "",
            avatar: draft.avatar,
            photoData: draft.photoData,
            accent: draft.accent,
            defaultCurrency: draft.currency,
            invoicePrefix: starterProfile.invoicePrefix,
            password: draft.password || undefined,
            seedRoleCatalog: false,
          },
        ],
      });
      setDraft((prev) => ({ ...prev, password: "" }));
      setPasswordConfirmation("");
    });
  }

  return (
    <m.main
      aria-label="BillFlow setup"
      aria-hidden={!isPresent || undefined}
      inert={!isPresent}
      className="fixed inset-0 z-[120] flex flex-col overflow-y-auto bg-[#0c1019] text-white"
      style={{
        backgroundImage:
          "radial-gradient(ellipse at 50% 12%, #1b2943 0%, #0c1019 62%)",
      }}
      exit={{ opacity: 0, transition: { duration: reducedMotion ? 0 : 0.17 } }}
    >
      <header className="app-drag-region sticky top-0 z-10 flex min-h-[96px] items-end justify-between gap-4 px-7 pb-4 pt-10 sm:px-12">
        <div className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
          <Image
            src="/brand/logo-white.png"
            width={24}
            height={24}
            alt=""
            unoptimized
          />
          BillFlow
        </div>
        {index >= 0 && (
          <div className="flex items-center gap-3 text-xs font-medium text-slate-300">
            <span>
              Step {index + 1} of {steps.length}
            </span>
            <progress
              className="h-1.5 w-20 appearance-none overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-white/20 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-sky-300"
              aria-label="Setup progress"
              value={index + 1}
              max={steps.length}
            />
          </div>
        )}
      </header>

      <div className="mx-auto flex w-full max-w-[580px] flex-1 items-center px-6 py-8 sm:px-10">
        <div className="relative w-full">
          <AnimatePresence initial={false} mode="popLayout" custom={direction}>
            <StepPanel key={current} direction={direction}>
              {current === "picker" && (
                <section
                  className="text-center"
                  aria-labelledby="setup-picker-title"
                >
                  <h1 id="setup-picker-title" className={SETUP_TITLE_STYLE}>
                    Who’s working?
                  </h1>
                  <p className="mt-3 text-sm text-slate-300">
                    Add a profile to set up your BillFlow workspace.
                  </p>
                  <button
                    type="button"
                    data-setup-focus
                    className="group mx-auto mt-8 flex flex-col items-center gap-3 rounded-2xl text-sm font-semibold text-slate-100 outline-offset-8 focus-visible:outline-2 focus-visible:outline-sky-200 cursor-pointer"
                    onClick={() => go("name")}
                  >
                    <span className="grid size-28 place-items-center rounded-[22px] border border-dashed border-slate-400 bg-white/[0.05] text-sky-100 transition-colors group-hover:border-sky-200 group-hover:bg-sky-300/[0.12]">
                      <Plus size={34} strokeWidth={1.6} aria-hidden="true" />
                    </span>
                    Add profile
                  </button>
                </section>
              )}

              {current !== "picker" && current !== "permissions" && (
                <ProfileStepFields
                  step={current as GuidedCreateStep}
                  idPrefix="setup"
                  draft={draft}
                  onDraftChange={(patch) =>
                    setDraft((prev) => ({ ...prev, ...patch }))
                  }
                  fieldCopy={ONBOARDING_FIELD_COPY}
                  currencyHint="This is the default for new invoices and reports."
                  passwordHint="Optional. Use at least 4 characters. You’ll enter it when unlocking this profile."
                  nameRequiredMessage="Enter the name you’d like to use."
                  reviewPasswordText={
                    draft.password ? "Password set" : "No password"
                  }
                  error={error}
                  onClearError={() => setError("")}
                  onSetError={setError}
                  busy={Boolean(busy)}
                  onBack={back}
                  onAdvance={(next) => go(next)}
                  onSubmitProfile={saveProfile}
                  passwordConfirmation={passwordConfirmation}
                  onPasswordConfirmationChange={setPasswordConfirmation}
                  showPasswords={showPasswords}
                  onToggleShowPasswords={() => setShowPasswords((v) => !v)}
                  passwordError={passwordError}
                  onPasswordErrorChange={setPasswordError}
                />
              )}

              {current === "permissions" && (
                <section aria-labelledby="setup-permissions-title">
                  <h1
                    id="setup-permissions-title"
                    data-setup-focus
                    tabIndex={-1}
                    className={SETUP_TITLE_STYLE}
                  >
                    Optional permissions
                  </h1>
                  <p className={SETUP_HINT_STYLE}>
                    {activeProfile.name} is ready. Choose what BillFlow can use
                    on this device.
                  </p>
                  <ul className="mt-6 divide-y divide-white/15 rounded-2xl border border-slate-600 bg-white/[0.04] px-5">
                    <li className="flex flex-wrap items-center gap-3 py-4">
                      <Bell
                        size={20}
                        className="text-sky-200"
                        aria-hidden="true"
                      />
                      <div className="min-w-[160px] flex-1 text-sm">
                        <h2 className="font-semibold">Notifications</h2>
                        <p className="mt-0.5 text-xs leading-5 text-slate-300">
                          {desktopSetup?.notificationsEnabled
                            ? isWindows
                              ? "Windows notifications are active. Check Windows settings if banners are muted."
                              : "System notifications are active. Allow BillFlow in the system prompt if asked."
                            : "In-app notifications are enabled by default. Switch to System if you want OS alerts."}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div
                          className="inline-flex rounded-xl border border-white/20 bg-white/[0.04] p-1"
                          role="group"
                          aria-label="Notification style"
                        >
                          <button
                            type="button"
                            aria-pressed={!desktopSetup?.notificationsEnabled}
                            disabled={Boolean(busy)}
                            onClick={() =>
                              void run("notifications", async () => {
                                await window.billflow!.integrations.disableNotifications?.();
                                setNotificationDeliveryMode("in-app");
                                await refreshProfiles();
                              })
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                              !desktopSetup?.notificationsEnabled
                                ? "bg-white text-slate-950"
                                : "text-slate-200 hover:bg-white/10"
                            }`}
                          >
                            In-app
                          </button>
                          <button
                            type="button"
                            aria-pressed={Boolean(
                              desktopSetup?.notificationsEnabled,
                            )}
                            disabled={Boolean(busy)}
                            onClick={() =>
                              void run("notifications", async () => {
                                await window.billflow!.integrations.requestNotifications();
                                setNotificationDeliveryMode("native");
                                await refreshProfiles();
                              })
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                              desktopSetup?.notificationsEnabled
                                ? "bg-white text-slate-950"
                                : "text-slate-200 hover:bg-white/10"
                            }`}
                          >
                            System
                          </button>
                        </div>
                        {desktopSetup?.notificationsEnabled && (
                          <button
                            type="button"
                            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-sky-200 underline underline-offset-4 hover:text-white cursor-pointer"
                            disabled={Boolean(busy)}
                            onClick={() =>
                              void run("notifications", async () => {
                                await window.billflow!.integrations.openNotificationSettings();
                              })
                            }
                          >
                            {isWindows ? "Windows settings" : "System settings"}
                          </button>
                        )}
                      </div>
                    </li>
                    {isMac && (
                      <li className="flex flex-wrap items-center gap-3 py-4">
                        <CalendarDays
                          size={20}
                          className="text-sky-200"
                          aria-hidden="true"
                        />
                        <div className="min-w-[160px] flex-1 text-sm">
                          <h2 className="font-semibold">Apple Calendar</h2>
                          <p className="mt-0.5 text-xs leading-5 text-slate-300">
                            Sync tasks and events using macOS Automation.
                          </p>
                        </div>
                        {desktopSetup?.calendarConnected ? (
                          <span className="px-3 py-2 text-sm font-medium text-emerald-200">
                            Connected
                          </span>
                        ) : (
                          <button
                            type="button"
                            className={SETUP_SECONDARY_STYLE}
                            disabled={Boolean(busy)}
                            onClick={() =>
                              void run("calendar", async () => {
                                await window.billflow!.integrations.connectCalendar();
                                await refreshProfiles();
                              })
                            }
                          >
                            {busy === "calendar"
                              ? "Connecting…"
                              : "Connect Calendar"}
                          </button>
                        )}
                      </li>
                    )}
                  </ul>
                  {error && (
                    <p role="alert" className="mt-3 text-sm text-rose-200">
                      {error}
                    </p>
                  )}
                  <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-slate-300">
                      You can set these up later.
                    </p>
                    <button
                      type="button"
                      className={SETUP_PRIMARY_STYLE}
                      disabled={Boolean(busy)}
                      onClick={() => void run("finish", finishSetup)}
                    >
                      Open BillFlow <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  </div>
                </section>
              )}
            </StepPanel>
          </AnimatePresence>
        </div>
      </div>
    </m.main>
  );
}
