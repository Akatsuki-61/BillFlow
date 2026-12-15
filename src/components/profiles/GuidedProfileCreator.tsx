"use client";

import { useState } from "react";
import { AnimatePresence } from "motion/react";
import {
  GUIDED_CREATE_STEPS,
  ProfileStepFields,
  StepPanel,
  type GuidedCreateStep,
  type GuidedProfileDraft,
  type GuidedQuestionCopy,
  type GuidedQuestionKey,
} from "./ProfileStepFields";

export { GUIDED_CREATE_STEPS };
export type { GuidedCreateStep, GuidedProfileDraft };

const GUIDED_FIELD_COPY: Record<GuidedQuestionKey, GuidedQuestionCopy> = {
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
};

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

  return (
    <div className="mx-auto flex w-full max-w-[580px] min-h-full items-center px-6 py-8 sm:px-10 select-text">
      <div className="relative w-full">
        <AnimatePresence initial={false} mode="popLayout" custom={direction}>
          <StepPanel key={current} direction={direction}>
            <ProfileStepFields
              step={current}
              idPrefix="guided-setup"
              draft={draft}
              onDraftChange={(patch) => onDraftChange({ ...draft, ...patch })}
              fieldCopy={GUIDED_FIELD_COPY}
              currencyHint="This is the default for new invoices and reports in this workspace."
              passwordHint="Optional. Use a 4-digit PIN or at least 4 characters. You’ll enter it when unlocking this profile."
              nameRequiredMessage="Enter a name for this profile."
              reviewPasswordText={
                draft.password
                  ? /^\d{4}$/.test(draft.password)
                    ? "4-digit PIN set"
                    : "Password set"
                  : "No password"
              }
              error={error}
              onClearError={() => setError("")}
              onSetError={setError}
              busy={busy}
              onBack={back}
              onAdvance={(next) =>
                goToIndex(GUIDED_CREATE_STEPS.indexOf(next), 1)
              }
              onSubmitProfile={() => void handleCreate()}
              passwordConfirmation={passwordConfirmation}
              onPasswordConfirmationChange={setPasswordConfirmation}
              showPasswords={showPasswords}
              onToggleShowPasswords={() => setShowPasswords((v) => !v)}
              passwordError={passwordError}
              onPasswordErrorChange={setPasswordError}
              validateMinPasswordLength
            />
          </StepPanel>
        </AnimatePresence>
      </div>
    </div>
  );
}
