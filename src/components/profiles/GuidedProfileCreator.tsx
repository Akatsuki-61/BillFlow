"use client";

import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  AnimatePresence,
  m,
  useIsPresent,
  useReducedMotion,
} from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Trash2,
  Upload,
} from "@/components/icons";
import { readLocalImage } from "@/components/ui/ImageUpload";
import type { Currency } from "@/types/billing";
import type { AccentPreference } from "@/lib/theme";
import type { ProfileAvatar } from "@/types/profiles";
import {
  PROFILE_ACCENT_STYLES,
  PROFILE_AVATAR_ICONS,
  ProfileAvatarTile,
} from "./ProfileAvatarTile";

export const GUIDED_CREATE_STEPS = [
  "name",
  "avatar",
  "company",
  "email",
  "currency",
  "password",
  "review",
] as const;

export type GuidedCreateStep = (typeof GUIDED_CREATE_STEPS)[number];

export interface GuidedProfileDraft {
  name: string;
  avatar: ProfileAvatar;
  accent: AccentPreference;
  photoData: string | null;
  company: string;
  email: string;
  currency: Currency;
  password: string;
}

const fields = {
  name: {
    question: "What’s this profile’s name?",
    hint: "This is the name you’ll see on the profile switcher.",
    placeholder: "e.g. Consulting or Colombo Studio",
    autoComplete: "off",
    maxLength: 60,
  },
  company: {
    question: "Do you work under a company or studio name?",
    hint: "Optional. This name appears on invoices for this workspace. Leave blank to use the profile name.",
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
} as const;

const currencies = [
  ["USD", "US dollar"],
  ["LKR", "Sri Lankan rupee"],
  ["EUR", "Euro"],
  ["GBP", "British pound"],
  ["CAD", "Canadian dollar"],
] as const;

const actionStyle =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold outline-offset-4 transition-colors focus-visible:outline-2 disabled:opacity-45 cursor-pointer";
const primaryStyle = `${actionStyle} bg-white text-slate-950 hover:bg-slate-200 outline-white`;
const secondaryStyle = `${actionStyle} border border-white/25 text-slate-100 hover:bg-white/10 outline-white`;
const controlStyle =
  "w-full min-h-14 rounded-xl border border-slate-500 bg-slate-900 px-4 text-base text-white placeholder:text-slate-400 outline-offset-4 focus-visible:outline-2 focus-visible:outline-sky-200";

const StepPanel = forwardRef<
  HTMLDivElement,
  { direction: number; children: ReactNode }
>(function StepPanel({ direction, children }, forwardedRef) {
  const isPresent = useIsPresent();
  const reducedMotion = useReducedMotion();
  const panel = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    panel.current
      ?.querySelector<HTMLElement>("[data-setup-focus]")
      ?.focus({ preventScroll: true });
  }, []);

  return (
    <m.div
      ref={(element) => {
        panel.current = element;
        if (typeof forwardedRef === "function") forwardedRef(element);
        else if (forwardedRef) forwardedRef.current = element;
      }}
      className="w-full"
      custom={direction}
      variants={{
        initial: (dir: number) => ({
          opacity: 0,
          x: reducedMotion ? 0 : 18 * dir,
        }),
        exit: (dir: number) => ({
          opacity: 0,
          x: reducedMotion ? 0 : -12 * dir,
          transition: { duration: reducedMotion ? 0 : 0.14 },
        }),
      }}
      initial="initial"
      animate={{ opacity: 1, x: 0 }}
      exit="exit"
      transition={{ type: "spring", stiffness: 420, damping: 38, mass: 0.75 }}
      aria-hidden={!isPresent || undefined}
      inert={!isPresent}
    >
      {children}
    </m.div>
  );
});

interface GuidedProfileCreatorProps {
  draft: GuidedProfileDraft;
  onDraftChange: (next: GuidedProfileDraft) => void;
  stepIndex: number;
  onStepIndexChange: (nextIndex: number) => void;
  busy: boolean;
  onCancel: () => void;
  onCreate: (draft: GuidedProfileDraft) => Promise<void>;
}

export function GuidedProfileCreator({
  draft,
  onDraftChange,
  stepIndex,
  onStepIndexChange,
  busy,
  onCancel,
  onCreate,
}: GuidedProfileCreatorProps) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState(
    draft.password,
  );
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordError, setPasswordError] = useState<{
    field: "password" | "passwordConfirmation";
    message: string;
  } | null>(null);
  const [direction, setDirection] = useState(1);
  const [error, setError] = useState("");

  const current: GuidedCreateStep =
    GUIDED_CREATE_STEPS[stepIndex] ?? GUIDED_CREATE_STEPS[0];
  const question =
    current === "name" || current === "company" || current === "email"
      ? current
      : null;
  const field = question ? fields[question] : null;
  const invoiceName = draft.company.trim() || draft.name.trim();

  function goToIndex(nextIndex: number, travel = 1) {
    setError("");
    setPasswordError(null);
    setShowPasswords(false);
    setDirection(travel);
    onStepIndexChange(nextIndex);
  }

  function back() {
    if (stepIndex <= 0) {
      onCancel();
      return;
    }
    goToIndex(stepIndex - 1, -1);
  }

  function nextQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (current === "name" && !draft.name.trim()) {
      setError("Enter a name for this profile.");
      return;
    }
    goToIndex(stepIndex + 1, 1);
  }

  function nextPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.password.trim()) {
      setPasswordError({
        field: "password",
        message: "Enter a password that contains more than spaces.",
      });
      event.currentTarget
        .querySelector<HTMLInputElement>("#guided-setup-password")
        ?.focus();
      return;
    }
    if (draft.password.length < 4) {
      setPasswordError({
        field: "password",
        message: "Password must be at least 4 characters.",
      });
      event.currentTarget
        .querySelector<HTMLInputElement>("#guided-setup-password")
        ?.focus();
      return;
    }
    if (draft.password !== passwordConfirmation) {
      setPasswordError({
        field: "passwordConfirmation",
        message: "The passwords don’t match.",
      });
      event.currentTarget
        .querySelector<HTMLInputElement>("#guided-setup-password-confirmation")
        ?.focus();
      return;
    }
    goToIndex(GUIDED_CREATE_STEPS.indexOf("review"), 1);
  }

  function skipPassword() {
    onDraftChange({ ...draft, password: "" });
    setPasswordConfirmation("");
    goToIndex(GUIDED_CREATE_STEPS.indexOf("review"), 1);
  }

  async function handlePhotoFile(file: File | null) {
    setPhotoError("");
    if (!file) {
      onDraftChange({ ...draft, photoData: null });
      return;
    }
    setPhotoBusy(true);
    try {
      const encoded = await readLocalImage(file, 360, 360);
      onDraftChange({ ...draft, photoData: encoded });
    } catch (failure) {
      setPhotoError(
        failure instanceof Error ? failure.message : "Could not load photo.",
      );
    } finally {
      setPhotoBusy(false);
    }
  }

  async function handleCreate() {
    if (busy) return;
    setError("");
    try {
      await onCreate(draft);
      setPasswordConfirmation("");
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "BillFlow couldn’t create the profile.",
      );
    }
  }

  const titleStyle =
    "font-semibold tracking-tight text-[clamp(1.8rem,4vw,2.75rem)] leading-[1.12] text-white focus:outline-none";
  const hintStyle = "mt-3 max-w-[52ch] text-sm leading-6 text-slate-300";
  const nextButton = (
    <button type="submit" className={primaryStyle}>
      Continue <ArrowRight size={17} aria-hidden="true" />
    </button>
  );

  return (
    <div className="mx-auto flex w-full max-w-[580px] min-h-full items-center px-6 py-8 sm:px-10 select-text">
      <div className="relative w-full">
        <AnimatePresence initial={false} mode="popLayout" custom={direction}>
          <StepPanel key={current} direction={direction}>
            {question && field && (
              <form
                onSubmit={nextQuestion}
                aria-labelledby={`guided-setup-${question}-title`}
              >
                <h1
                  id={`guided-setup-${question}-title`}
                  className={titleStyle}
                >
                  <label htmlFor={`guided-setup-${question}`}>
                    {field.question}
                  </label>
                </h1>
                <p id={`guided-setup-${question}-hint`} className={hintStyle}>
                  {field.hint}
                </p>
                <input
                  id={`guided-setup-${question}`}
                  name={question}
                  data-setup-focus
                  className={`${controlStyle} mt-7`}
                  aria-describedby={`guided-setup-${question}-hint${error ? " guided-setup-field-error" : ""}`}
                  aria-invalid={error ? true : undefined}
                  type={question === "email" ? "email" : "text"}
                  required={question === "name"}
                  maxLength={field.maxLength}
                  autoComplete={field.autoComplete}
                  enterKeyHint="next"
                  placeholder={field.placeholder}
                  value={draft[question]}
                  onChange={(event) => {
                    onDraftChange({ ...draft, [question]: event.target.value });
                    if (error) setError("");
                  }}
                />
                {error && (
                  <p
                    id="guided-setup-field-error"
                    role="alert"
                    className="mt-3 text-sm text-rose-200"
                  >
                    {error}
                  </p>
                )}
                <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    className={secondaryStyle}
                    onClick={back}
                  >
                    <ArrowLeft size={16} aria-hidden="true" /> Back
                  </button>
                  {nextButton}
                </div>
              </form>
            )}

            {current === "avatar" && (
              <section aria-labelledby="guided-setup-avatar-title">
                <h1
                  id="guided-setup-avatar-title"
                  data-setup-focus
                  tabIndex={-1}
                  className={titleStyle}
                >
                  Choose your profile icon
                </h1>
                <p className={hintStyle}>
                  Pick an icon and accent color, or upload a photo. You can
                  change this anytime in Settings.
                </p>

                <div
                  className="mt-6 rounded-2xl border border-slate-600 bg-white/[0.04] p-5 space-y-5"
                  onDragOver={(event) => {
                    if (event.dataTransfer?.types?.includes("Files")) {
                      event.preventDefault();
                    }
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    const file = event.dataTransfer.files?.[0] ?? null;
                    if (file && !photoBusy) void handlePhotoFile(file);
                  }}
                >
                  <div className="flex flex-wrap items-center gap-4 border-b border-white/15 pb-4">
                    <ProfileAvatarTile
                      name={draft.name.trim() || "Profile"}
                      avatar={draft.avatar}
                      accent={draft.accent}
                      photoData={draft.photoData}
                      size="xl"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={(event) => {
                          const file = event.target.files?.[0] ?? null;
                          if (file) void handlePhotoFile(file);
                          event.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        className={secondaryStyle}
                        disabled={photoBusy}
                        onClick={() => photoInputRef.current?.click()}
                      >
                        <Upload size={16} aria-hidden="true" />
                        {photoBusy
                          ? "Uploading…"
                          : draft.photoData
                            ? "Change photo"
                            : "Upload photo"}
                      </button>
                      {draft.photoData && (
                        <button
                          type="button"
                          className={secondaryStyle}
                          disabled={photoBusy}
                          onClick={() => void handlePhotoFile(null)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  {photoError && (
                    <p role="alert" className="text-sm text-rose-200">
                      {photoError}
                    </p>
                  )}

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-300">
                        Icon
                      </p>
                      <div className="grid grid-cols-4 gap-2">
                        {(
                          Object.entries(PROFILE_AVATAR_ICONS) as Array<
                            [
                              ProfileAvatar,
                              (typeof PROFILE_AVATAR_ICONS)[ProfileAvatar],
                            ]
                          >
                        ).map(([icon, Icon]) => {
                          const selected =
                            !draft.photoData && draft.avatar === icon;
                          const label =
                            icon === "cpu"
                              ? "CPU"
                              : icon[0].toUpperCase() + icon.slice(1);
                          return (
                            <button
                              key={icon}
                              type="button"
                              aria-pressed={selected}
                              title={label}
                              aria-label={label}
                              onClick={() =>
                                onDraftChange({
                                  ...draft,
                                  avatar: icon,
                                  photoData: null,
                                })
                              }
                              className={`relative grid h-11 place-items-center rounded-xl border transition-colors cursor-pointer ${
                                selected
                                  ? "border-white bg-white text-slate-950"
                                  : "border-white/15 bg-white/[0.05] text-slate-200 hover:bg-white/[0.12]"
                              }`}
                            >
                              <Icon className="size-4.5" strokeWidth={1.8} />
                              {selected && (
                                <span className="sr-only">Selected</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-300">
                        Accent color
                      </p>
                      <div className="flex flex-wrap gap-2.5">
                        {(
                          Object.entries(PROFILE_ACCENT_STYLES) as Array<
                            [
                              AccentPreference,
                              (typeof PROFILE_ACCENT_STYLES)[AccentPreference],
                            ]
                          >
                        ).map(([accentKey, style]) => {
                          const selected = draft.accent === accentKey;
                          return (
                            <button
                              key={accentKey}
                              type="button"
                              aria-pressed={selected}
                              aria-label={style.label}
                              title={style.label}
                              onClick={() =>
                                onDraftChange({
                                  ...draft,
                                  accent: accentKey,
                                })
                              }
                              className={`grid size-10 place-items-center rounded-full border transition-transform cursor-pointer ${
                                selected
                                  ? "scale-105 border-white ring-2 ring-white/80 ring-offset-2 ring-offset-[#0c1019]"
                                  : "border-white/25 opacity-80 hover:opacity-100"
                              }`}
                              style={{ backgroundColor: style.swatch }}
                            >
                              {selected && (
                                <Check size={16} className="text-white" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    className={secondaryStyle}
                    onClick={back}
                  >
                    <ArrowLeft size={16} aria-hidden="true" /> Back
                  </button>
                  <button
                    type="button"
                    className={primaryStyle}
                    onClick={() =>
                      goToIndex(GUIDED_CREATE_STEPS.indexOf("company"), 1)
                    }
                  >
                    Continue <ArrowRight size={17} aria-hidden="true" />
                  </button>
                </div>
              </section>
            )}

            {current === "currency" && (
              <form
                onSubmit={nextQuestion}
                aria-labelledby="guided-setup-currency-title"
              >
                <h1 id="guided-setup-currency-title" className={titleStyle}>
                  <label htmlFor="guided-setup-currency">
                    Which currency do you bill in?
                  </label>
                </h1>
                <p id="guided-setup-currency-hint" className={hintStyle}>
                  This is the default for new invoices and reports in this
                  workspace.
                </p>
                <select
                  id="guided-setup-currency"
                  name="currency"
                  data-setup-focus
                  aria-describedby="guided-setup-currency-hint"
                  className={`${controlStyle} mt-7`}
                  value={draft.currency}
                  onChange={(event) =>
                    onDraftChange({
                      ...draft,
                      currency: event.target.value as Currency,
                    })
                  }
                >
                  {currencies.map(([code, label]) => (
                    <option key={code} value={code}>
                      {code} · {label}
                    </option>
                  ))}
                </select>
                <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    className={secondaryStyle}
                    onClick={back}
                  >
                    <ArrowLeft size={16} aria-hidden="true" /> Back
                  </button>
                  {nextButton}
                </div>
              </form>
            )}

            {current === "password" && (
              <form
                method="post"
                onSubmit={nextPassword}
                aria-labelledby="guided-setup-security-title"
              >
                <h1 id="guided-setup-security-title" className={titleStyle}>
                  Protect your profile
                </h1>
                <p id="guided-setup-password-hint" className={hintStyle}>
                  Optional. Use a 4-digit PIN or at least 4 characters. You’ll
                  enter it when unlocking this profile.
                </p>
                <div className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="guided-setup-password"
                      className="mb-2 block text-sm font-medium"
                    >
                      Password
                    </label>
                    <input
                      id="guided-setup-password"
                      name="password"
                      type={showPasswords ? "text" : "password"}
                      autoComplete="new-password"
                      enterKeyHint="next"
                      required
                      minLength={4}
                      maxLength={128}
                      data-setup-focus
                      className={controlStyle}
                      aria-invalid={
                        passwordError?.field === "password" || undefined
                      }
                      aria-describedby={`guided-setup-password-hint${passwordError?.field === "password" ? " guided-setup-password-error" : ""}`}
                      value={draft.password}
                      onChange={(event) => {
                        onDraftChange({
                          ...draft,
                          password: event.target.value,
                        });
                        setPasswordError(null);
                      }}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="guided-setup-password-confirmation"
                      className="mb-2 block text-sm font-medium"
                    >
                      Confirm password
                    </label>
                    <input
                      id="guided-setup-password-confirmation"
                      name="passwordConfirmation"
                      type={showPasswords ? "text" : "password"}
                      autoComplete="new-password"
                      enterKeyHint="next"
                      required
                      maxLength={128}
                      className={controlStyle}
                      aria-invalid={
                        passwordError?.field === "passwordConfirmation" ||
                        undefined
                      }
                      aria-describedby={
                        passwordError?.field === "passwordConfirmation"
                          ? "guided-setup-password-error"
                          : undefined
                      }
                      value={passwordConfirmation}
                      onChange={(event) => {
                        setPasswordConfirmation(event.target.value);
                        setPasswordError(null);
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    aria-pressed={showPasswords}
                    className="rounded px-1 py-1 text-sm text-slate-200 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-200 cursor-pointer"
                    onClick={() => setShowPasswords(!showPasswords)}
                  >
                    Show passwords
                  </button>
                </div>
                {passwordError && (
                  <p
                    id="guided-setup-password-error"
                    role="alert"
                    className="mt-3 text-sm text-rose-200"
                  >
                    {passwordError.message}
                  </p>
                )}
                <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    className={secondaryStyle}
                    onClick={back}
                  >
                    <ArrowLeft size={16} aria-hidden="true" /> Back
                  </button>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      className={secondaryStyle}
                      onClick={skipPassword}
                    >
                      Skip password
                    </button>
                    {nextButton}
                  </div>
                </div>
              </form>
            )}

            {current === "review" && (
              <section aria-labelledby="guided-setup-review-title">
                <h1
                  id="guided-setup-review-title"
                  data-setup-focus
                  tabIndex={-1}
                  className={titleStyle}
                >
                  Review your profile
                </h1>
                <div className="mt-6 rounded-2xl border border-slate-600 bg-white/[0.04] p-5">
                  <div className="flex items-center gap-4">
                    <ProfileAvatarTile
                      name={draft.name.trim()}
                      avatar={draft.avatar}
                      accent={draft.accent}
                      photoData={draft.photoData}
                    />
                    <h2 className="min-w-0 break-words text-lg font-semibold">
                      {draft.name.trim()}
                    </h2>
                  </div>
                  <dl className="mt-4 space-y-3 border-t border-white/15 pt-4 text-sm">
                    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                      <dt className="text-slate-300">Invoice name</dt>
                      <dd className="break-all">{invoiceName}</dd>
                    </div>
                    {draft.email.trim() && (
                      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                        <dt className="text-slate-300">Invoice email</dt>
                        <dd className="break-all">{draft.email.trim()}</dd>
                      </div>
                    )}
                    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                      <dt className="text-slate-300">Billing currency</dt>
                      <dd>{draft.currency}</dd>
                    </div>
                    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                      <dt className="text-slate-300">Profile protection</dt>
                      <dd>
                        {draft.password
                          ? /^\d{4}$/.test(draft.password)
                            ? "4-digit PIN set"
                            : "Password set"
                          : "No password"}
                      </dd>
                    </div>
                  </dl>
                </div>
                {error && (
                  <p role="alert" className="mt-3 text-sm text-rose-200">
                    {error}
                  </p>
                )}
                <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    className={secondaryStyle}
                    onClick={back}
                  >
                    <ArrowLeft size={16} aria-hidden="true" /> Back
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className={primaryStyle}
                    onClick={() => void handleCreate()}
                  >
                    {busy ? "Creating profile…" : "Create profile"}
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                </div>
              </section>
            )}
          </StepPanel>
        </AnimatePresence>
      </div>
    </div>
  );
}
