"use client";

import type { Dispatch, SetStateAction } from "react";
import { PhoneField } from "@/components/ui/PhoneField";
import {
  WorkspaceProfileFields,
  type WorkspaceProfileDraft,
} from "@/components/settings/WorkspaceProfileFields";
import type { UpdateSettingsInput } from "@/types/settings";

interface ProfileSettingsTabProps {
  profileDraft: WorkspaceProfileDraft;
  setProfileDraft: Dispatch<SetStateAction<WorkspaceProfileDraft>>;
  formState: UpdateSettingsInput;
  setFormState: Dispatch<SetStateAction<UpdateSettingsInput>>;
  formErrors: Record<string, string>;
}

export function ProfileSettingsTab({
  profileDraft,
  setProfileDraft,
  formState,
  setFormState,
  formErrors,
}: ProfileSettingsTabProps) {
  return (
    <div className="settings-section space-y-6">
      <WorkspaceProfileFields
        draft={profileDraft}
        settings={formState}
        onProfileChange={(patch) =>
          setProfileDraft((previous) => ({ ...previous, ...patch }))
        }
        onSettingsChange={(patch) =>
          setFormState((previous) => ({ ...previous, ...patch }))
        }
      />
      {/* Basic Personal Info */}
      <div className="ui-card p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-content-neutral-900">
            Invoice contact details
          </h2>
          <p className="text-xs text-content-neutral-500 mt-1">
            Enter your name and contact details. These will appear at the top of
            every invoice you send to clients.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="settings-your-name-or-studio-name"
              className="block text-xs font-medium text-content-neutral-700 mb-1"
            >
              Business or studio name
            </label>
            <input
              id="settings-your-name-or-studio-name"
              type="text"
              value={formState.businessName || ""}
              onChange={(e) =>
                setFormState({
                  ...formState,
                  businessName: e.target.value,
                })
              }
              placeholder="e.g. Kasun Perera or Galle Digital Studio"
              className="ui-field w-full px-3 border border-line-neutral-200 focus:border-accent focus:ring-1 focus:ring-accent outline-none transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="settings-what-do-you-do-title"
              className="block text-xs font-medium text-content-neutral-700 mb-1"
            >
              Professional title
            </label>
            <input
              id="settings-what-do-you-do-title"
              type="text"
              value={formState.professionalTitle || ""}
              onChange={(e) =>
                setFormState({
                  ...formState,
                  professionalTitle: e.target.value,
                })
              }
              placeholder="e.g. Software Developer & AI Consultant"
              className="ui-field w-full px-3 border border-line-neutral-200 focus:border-accent focus:ring-1 focus:ring-accent outline-none transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="settings-email-address"
              className="block text-xs font-medium text-content-neutral-700 mb-1"
            >
              Email Address
            </label>
            <input
              id="settings-email-address"
              type="email"
              value={formState.email || ""}
              onChange={(e) =>
                setFormState({
                  ...formState,
                  email: e.target.value,
                })
              }
              placeholder="kasun@galledigital.lk"
              className={`ui-field w-full px-3 py-2 text-sm bg-surface-neutral-50/50 border rounded-xl focus:bg-surface outline-none transition-colors ${
                formErrors.email
                  ? "border-line-rose-400 focus:ring-line-rose-400"
                  : "border-line-neutral-200 focus:border-accent focus:ring-1 focus:ring-accent"
              }`}
            />
            {formErrors.email && (
              <p className="text-xs text-content-rose-600 mt-1">
                {formErrors.email}
              </p>
            )}
          </div>

          <PhoneField
            label="Business phone number"
            value={formState.phone || ""}
            onChange={(phone) =>
              setFormState((previous) => ({ ...previous, phone }))
            }
          />

          <div className="sm:col-span-2">
            <label
              htmlFor="settings-website"
              className="block text-xs font-medium text-content-neutral-700 mb-1"
            >
              Website or Portfolio{" "}
              <span className="text-content-neutral-400 font-normal">
                (Optional)
              </span>
            </label>
            <input
              id="settings-website"
              type="text"
              value={formState.website || ""}
              onChange={(e) =>
                setFormState({
                  ...formState,
                  website: e.target.value,
                })
              }
              placeholder="https://galledigital.lk"
              className="ui-field w-full px-3 border border-line-neutral-200 focus:border-accent focus:ring-1 focus:ring-accent outline-none transition-colors"
            />
          </div>
        </div>
      </div>

      {/* Address & Tax Number */}
      <div className="ui-card p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-content-neutral-900">
            Address & Tax Information
          </h2>
          <p className="text-xs text-content-neutral-500 mt-1">
            Optional details if you want your physical location or tax
            registration number printed on invoices.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="settings-your-address-or-city"
              className="block text-xs font-medium text-content-neutral-700 mb-1"
            >
              Your Address or City
            </label>
            <textarea
              id="settings-your-address-or-city"
              rows={3}
              value={formState.address || ""}
              onChange={(e) =>
                setFormState({
                  ...formState,
                  address: e.target.value,
                })
              }
              placeholder="No. 18, Havelock Road&#10;Colombo 05, Sri Lanka"
              className="ui-field ui-textarea w-full px-3 border border-line-neutral-200 focus:border-accent focus:ring-1 focus:ring-accent outline-none transition-colors resize-none leading-relaxed"
            />
          </div>

          <div>
            <label
              htmlFor="settings-tax-id"
              className="block text-xs font-medium text-content-neutral-700 mb-1"
            >
              Tax / Business Number{" "}
              <span className="text-content-neutral-400 font-normal">
                (Optional)
              </span>
            </label>
            <input
              id="settings-tax-id"
              type="text"
              value={formState.taxId || ""}
              onChange={(e) =>
                setFormState({
                  ...formState,
                  taxId: e.target.value,
                })
              }
              placeholder="e.g. VAT or Tax ID number"
              className="ui-field w-full px-3 border border-line-neutral-200 focus:border-accent focus:ring-1 focus:ring-accent outline-none transition-colors"
            />
            <p className="text-[11px] text-content-neutral-400 mt-1 leading-relaxed">
              Leave blank if you are not registered for VAT or sales tax.
            </p>
          </div>
        </div>
      </div>

      {/* Where Clients Send Payment */}
      <div className="ui-card p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-content-neutral-900">
            How Clients Pay You
          </h2>
          <p className="text-xs text-content-neutral-500 mt-1">
            Add your bank details, Wise link, or PayPal address. These
            instructions will be printed at the bottom of your invoices.
          </p>
        </div>

        <div>
          <textarea
            rows={4}
            value={formState.paymentDetails || ""}
            onChange={(e) =>
              setFormState({
                ...formState,
                paymentDetails: e.target.value,
              })
            }
            placeholder={
              "Bank: Commercial Bank of Ceylon\nAccount Name: Kasun Perera\nAccount No: 8004 1295 6701 (Colombo 05)\nWise / PayPal: kasun@galledigital.lk"
            }
            className="ui-field ui-textarea w-full px-3 border border-line-neutral-200 focus:border-accent focus:ring-1 focus:ring-accent outline-none transition-colors resize-none font-mono leading-relaxed"
          />
        </div>
      </div>
    </div>
  );
}
