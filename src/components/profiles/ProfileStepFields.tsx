"use client";

import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { m, useIsPresent, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, Trash2, Upload } from "@/components/icons";
import { readLocalImage } from "@/components/ui/ImageUpload";
import { CURRENCY_OPTIONS } from "@/lib/options";
import type { AccentPreference } from "@/lib/theme";
import type { Currency } from "@/types/billing";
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

export interface GuidedQuestionCopy {
  question: string;
  hint: string;
  placeholder: string;
  autoComplete: string;
  maxLength: number;
}

export type GuidedQuestionKey = "name" | "company" | "email";

export const SETUP_ACTION_STYLE =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold outline-offset-4 transition-colors focus-visible:outline-2 disabled:opacity-45 cursor-pointer";
export const SETUP_PRIMARY_STYLE = `${SETUP_ACTION_STYLE} bg-white text-slate-950 hover:bg-slate-200 outline-white`;
export const SETUP_SECONDARY_STYLE = `${SETUP_ACTION_STYLE} border border-white/25 text-slate-100 hover:bg-white/10 outline-white`;
export const SETUP_CONTROL_STYLE =
  "w-full min-h-14 rounded-xl border border-slate-500 bg-slate-900 px-4 text-base text-white placeholder:text-slate-400 outline-offset-4 focus-visible:outline-2 focus-visible:outline-sky-200";
export const SETUP_TITLE_STYLE =
  "font-semibold tracking-tight text-[clamp(1.8rem,4vw,2.75rem)] leading-[1.12] text-white focus:outline-none";
export const SETUP_HINT_STYLE =
  "mt-3 max-w-[52ch] text-sm leading-6 text-slate-300";

export const StepPanel = forwardRef<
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

interface ProfileStepFieldsProps {
  step: GuidedCreateStep;
  idPrefix: string;
  draft: GuidedProfileDraft;
  onDraftChange: (patch: Partial<GuidedProfileDraft>) => void;
  fieldCopy: Record<GuidedQuestionKey, GuidedQuestionCopy>;
  currencyHint: string;
  passwordHint: string;
  nameRequiredMessage: string;
  reviewPasswordText: string;
  error: string;
  onClearError: () => void;
  onSetError: (msg: string) => void;
  busy: boolean;
  onBack: () => void;
  onAdvance: (next: GuidedCreateStep) => void;
  onSubmitProfile: () => void;
  passwordConfirmation: string;
  onPasswordConfirmationChange: (val: string) => void;
  showPasswords: boolean;
  onToggleShowPasswords: () => void;
  passwordError: {
    field: "password" | "passwordConfirmation";
    message: string;
  } | null;
  onPasswordErrorChange: (
    err: { field: "password" | "passwordConfirmation"; message: string } | null,
  ) => void;
  validateMinPasswordLength?: boolean;
}

export function ProfileStepFields({
  step,
  idPrefix,
  draft,
  onDraftChange,
  fieldCopy,
  currencyHint,
  passwordHint,
  nameRequiredMessage,
  reviewPasswordText,
  error,
  onClearError,
  onSetError,
  busy,
  onBack,
  onAdvance,
  onSubmitProfile,
  passwordConfirmation,
  onPasswordConfirmationChange,
  showPasswords,
  onToggleShowPasswords,
  passwordError,
  onPasswordErrorChange,
  validateMinPasswordLength = false,
}: ProfileStepFieldsProps) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");

  const question: GuidedQuestionKey | null =
    step === "name" || step === "company" || step === "email" ? step : null;
  const field = question ? fieldCopy[question] : null;
  const invoiceName = draft.company.trim() || draft.name.trim();
  const nextStep =
    GUIDED_CREATE_STEPS[GUIDED_CREATE_STEPS.indexOf(step) + 1] ?? "review";

  async function handlePhotoFile(file: File | null) {
    setPhotoError("");
    if (!file) {
      onDraftChange({ photoData: null });
      return;
    }
    setPhotoBusy(true);
    try {
      const encoded = await readLocalImage(file, 360, 360);
      onDraftChange({ photoData: encoded });
    } catch (failure) {
      setPhotoError(
        failure instanceof Error ? failure.message : "Could not load photo.",
      );
    } finally {
      setPhotoBusy(false);
    }
  }

  function nextQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === "name" && !draft.name.trim()) {
      onSetError(nameRequiredMessage);
      return;
    }
    onAdvance(nextStep);
  }

  function nextPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.password.trim()) {
      onPasswordErrorChange({
        field: "password",
        message: "Enter a password that contains more than spaces.",
      });
      event.currentTarget
        .querySelector<HTMLInputElement>(`#${idPrefix}-password`)
        ?.focus();
      return;
    }
    if (validateMinPasswordLength && draft.password.length < 4) {
      onPasswordErrorChange({
        field: "password",
        message: "Password must be at least 4 characters.",
      });
      event.currentTarget
        .querySelector<HTMLInputElement>(`#${idPrefix}-password`)
        ?.focus();
      return;
    }
    if (draft.password !== passwordConfirmation) {
      onPasswordErrorChange({
        field: "passwordConfirmation",
        message: "The passwords don’t match.",
      });
      event.currentTarget
        .querySelector<HTMLInputElement>(`#${idPrefix}-password-confirmation`)
        ?.focus();
      return;
    }
    onAdvance("review");
  }

  function skipPassword() {
    onDraftChange({ password: "" });
    onPasswordConfirmationChange("");
    onAdvance("review");
  }

  const backButton = (
    <button
      type="button"
      disabled={step === "review" ? busy : undefined}
      className={SETUP_SECONDARY_STYLE}
      onClick={onBack}
    >
      <ArrowLeft size={16} aria-hidden="true" /> Back
    </button>
  );

  const continueSubmit = (
    <button type="submit" className={SETUP_PRIMARY_STYLE}>
      Continue <ArrowRight size={17} aria-hidden="true" />
    </button>
  );

  if (question && field) {
    return (
      <form
        onSubmit={nextQuestion}
        aria-labelledby={`${idPrefix}-${question}-title`}
      >
        <h1 id={`${idPrefix}-${question}-title`} className={SETUP_TITLE_STYLE}>
          <label htmlFor={`${idPrefix}-${question}`}>{field.question}</label>
        </h1>
        <p id={`${idPrefix}-${question}-hint`} className={SETUP_HINT_STYLE}>
          {field.hint}
        </p>
        <input
          id={`${idPrefix}-${question}`}
          name={question}
          data-setup-focus
          className={`${SETUP_CONTROL_STYLE} mt-7`}
          aria-describedby={`${idPrefix}-${question}-hint${error ? ` ${idPrefix}-field-error` : ""}`}
          aria-invalid={error ? true : undefined}
          type={question === "email" ? "email" : "text"}
          required={question === "name"}
          maxLength={field.maxLength}
          autoComplete={field.autoComplete}
          enterKeyHint="next"
          placeholder={field.placeholder}
          value={draft[question]}
          onChange={(event) => {
            onDraftChange({ [question]: event.target.value });
            if (error) onClearError();
          }}
        />
        {error && (
          <p
            id={`${idPrefix}-field-error`}
            role="alert"
            className="mt-3 text-sm text-rose-200"
          >
            {error}
          </p>
        )}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          {backButton}
          {continueSubmit}
        </div>
      </form>
    );
  }

  if (step === "avatar") {
    return (
      <section aria-labelledby={`${idPrefix}-avatar-title`}>
        <h1
          id={`${idPrefix}-avatar-title`}
          data-setup-focus
          tabIndex={-1}
          className={SETUP_TITLE_STYLE}
        >
          Choose your profile icon
        </h1>
        <p className={SETUP_HINT_STYLE}>
          Pick an icon and accent color, or upload a photo. You can change this
          anytime in Settings.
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
                className={SETUP_SECONDARY_STYLE}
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
                  className={SETUP_SECONDARY_STYLE}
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
                    [ProfileAvatar, (typeof PROFILE_AVATAR_ICONS)[ProfileAvatar]]
                  >
                ).map(([icon, Icon]) => {
                  const selected = !draft.photoData && draft.avatar === icon;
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
                        onDraftChange({ avatar: icon, photoData: null })
                      }
                      className={`relative grid h-11 place-items-center rounded-xl border transition-colors cursor-pointer ${
                        selected
                          ? "border-white bg-white text-slate-950"
                          : "border-white/15 bg-white/[0.05] text-slate-200 hover:bg-white/[0.12]"
                      }`}
                    >
                      <Icon className="size-4.5" strokeWidth={1.8} />
                      {selected && <span className="sr-only">Selected</span>}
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
                      onClick={() => onDraftChange({ accent: accentKey })}
                      className={`grid size-10 place-items-center rounded-full border transition-transform cursor-pointer ${
                        selected
                          ? "scale-105 border-white ring-2 ring-white/80 ring-offset-2 ring-offset-[#0c1019]"
                          : "border-white/25 opacity-80 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: style.swatch }}
                    >
                      {selected && <Check size={16} className="text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          {backButton}
          <button
            type="button"
            className={SETUP_PRIMARY_STYLE}
            onClick={() => onAdvance("company")}
          >
            Continue <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
      </section>
    );
  }

  if (step === "currency") {
    return (
      <form
        onSubmit={nextQuestion}
        aria-labelledby={`${idPrefix}-currency-title`}
      >
        <h1 id={`${idPrefix}-currency-title`} className={SETUP_TITLE_STYLE}>
          <label htmlFor={`${idPrefix}-currency`}>
            Which currency do you bill in?
          </label>
        </h1>
        <p id={`${idPrefix}-currency-hint`} className={SETUP_HINT_STYLE}>
          {currencyHint}
        </p>
        <select
          id={`${idPrefix}-currency`}
          name="currency"
          data-setup-focus
          aria-describedby={`${idPrefix}-currency-hint`}
          className={`${SETUP_CONTROL_STYLE} mt-7`}
          value={draft.currency}
          onChange={(event) =>
            onDraftChange({ currency: event.target.value as Currency })
          }
        >
          {CURRENCY_OPTIONS.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code} · {c.name}
            </option>
          ))}
        </select>
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          {backButton}
          {continueSubmit}
        </div>
      </form>
    );
  }

  if (step === "password") {
    return (
      <form
        method="post"
        onSubmit={nextPassword}
        aria-labelledby={`${idPrefix}-security-title`}
      >
        <h1 id={`${idPrefix}-security-title`} className={SETUP_TITLE_STYLE}>
          Protect your profile
        </h1>
        <p id={`${idPrefix}-password-hint`} className={SETUP_HINT_STYLE}>
          {passwordHint}
        </p>
        <div className="mt-6 space-y-4">
          <div>
            <label
              htmlFor={`${idPrefix}-password`}
              className="mb-2 block text-sm font-medium"
            >
              Password
            </label>
            <input
              id={`${idPrefix}-password`}
              name="password"
              type={showPasswords ? "text" : "password"}
              autoComplete="new-password"
              enterKeyHint="next"
              required
              minLength={4}
              maxLength={128}
              data-setup-focus
              className={SETUP_CONTROL_STYLE}
              aria-invalid={passwordError?.field === "password" || undefined}
              aria-describedby={`${idPrefix}-password-hint${passwordError?.field === "password" ? ` ${idPrefix}-password-error` : ""}`}
              value={draft.password}
              onChange={(event) => {
                onDraftChange({ password: event.target.value });
                onPasswordErrorChange(null);
              }}
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-password-confirmation`}
              className="mb-2 block text-sm font-medium"
            >
              Confirm password
            </label>
            <input
              id={`${idPrefix}-password-confirmation`}
              name="passwordConfirmation"
              type={showPasswords ? "text" : "password"}
              autoComplete="new-password"
              enterKeyHint="next"
              required
              maxLength={128}
              className={SETUP_CONTROL_STYLE}
              aria-invalid={
                passwordError?.field === "passwordConfirmation" || undefined
              }
              aria-describedby={
                passwordError?.field === "passwordConfirmation"
                  ? `${idPrefix}-password-error`
                  : undefined
              }
              value={passwordConfirmation}
              onChange={(event) => {
                onPasswordConfirmationChange(event.target.value);
                onPasswordErrorChange(null);
              }}
            />
          </div>
          <button
            type="button"
            aria-pressed={showPasswords}
            className="rounded px-1 py-1 text-sm text-slate-200 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-200 cursor-pointer"
            onClick={onToggleShowPasswords}
          >
            Show passwords
          </button>
        </div>
        {passwordError && (
          <p
            id={`${idPrefix}-password-error`}
            role="alert"
            className="mt-3 text-sm text-rose-200"
          >
            {passwordError.message}
          </p>
        )}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          {backButton}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={SETUP_SECONDARY_STYLE}
              onClick={skipPassword}
            >
              Skip password
            </button>
            {continueSubmit}
          </div>
        </div>
      </form>
    );
  }

  return (
    <section aria-labelledby={`${idPrefix}-review-title`}>
      <h1
        id={`${idPrefix}-review-title`}
        data-setup-focus
        tabIndex={-1}
        className={SETUP_TITLE_STYLE}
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
            <dd>{reviewPasswordText}</dd>
          </div>
        </dl>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-rose-200">
          {error}
        </p>
      )}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
        {backButton}
        <button
          type="button"
          disabled={busy}
          className={SETUP_PRIMARY_STYLE}
          onClick={onSubmitProfile}
        >
          {busy ? "Creating profile…" : "Create profile"}
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

interface PinCodeInputProps {
  digits: string[];
  onChange: (next: string[]) => void;
  onComplete?: (pin: string) => void;
  inputRefs: MutableRefObject<Array<HTMLInputElement | null>>;
  variant: "unlock" | "form";
  firstInputId?: string;
}

export function PinCodeInput({
  digits,
  onChange,
  onComplete,
  inputRefs,
  variant,
  firstInputId,
}: PinCodeInputProps) {
  const handleDigitChange = (index: number, rawValue: string) => {
    const digit = rawValue.replace(/\D/g, "").slice(-1);
    const next = [...digits];
    next[index] = digit;
    onChange(next);
    if (digit && index < 3) {
      inputRefs.current[index + 1]?.focus();
    }
    if (digit && index === 3 && next.every((d) => d.length === 1)) {
      onComplete?.(next.join(""));
    }
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  if (variant === "unlock") {
    return (
      <div className="flex items-center justify-center gap-3.5">
        {[0, 1, 2, 3].map((idx) => {
          const hasDigit = Boolean(digits[idx]);
          return (
            <m.div
              key={idx}
              animate={hasDigit ? { scale: [1, 1.07, 1] } : { scale: 1 }}
              transition={{ duration: 0.18 }}
            >
              <input
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                type="password"
                inputMode="numeric"
                maxLength={1}
                value={digits[idx]}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                aria-label={`PIN digit ${idx + 1}`}
                className="w-14 h-16 sm:w-16 sm:h-18 rounded-xl bg-white/[0.05] border-2 border-white/20 focus:border-white focus:bg-white/[0.09] focus:shadow-[0_0_0_4px_rgba(255,255,255,0.14)] text-center text-2xl font-mono text-white outline-none transition-[border-color,background-color,box-shadow]"
              />
            </m.div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5">
      {[0, 1, 2, 3].map((idx) => (
        <input
          id={idx === 0 ? firstInputId : undefined}
          key={idx}
          ref={(el) => {
            inputRefs.current[idx] = el;
          }}
          type="password"
          inputMode="numeric"
          maxLength={1}
          value={digits[idx]}
          onChange={(e) => handleDigitChange(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          placeholder="•"
          aria-label={`PIN digit ${idx + 1}`}
          className="w-12 h-12 rounded-xl bg-black/50 border border-white/20 focus:border-white text-center text-lg font-mono text-white outline-none"
        />
      ))}
    </div>
  );
}
