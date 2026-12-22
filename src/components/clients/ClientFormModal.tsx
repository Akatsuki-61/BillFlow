"use client";

import React from "react";
import { Building } from "@/components/icons";
import { Dialog } from "@/components/ui/Dialog";
import { DraftRestoreButton } from "@/components/ui/DraftRestoreButton";
import { ImageUpload } from "@/components/ui/ImageUpload";
import { PhoneField } from "@/components/ui/PhoneField";
import { Button } from "@/components/ui/Workspace";
import { validateClientEmail } from "@/lib/client-email";
import { CURRENCY_OPTIONS } from "@/lib/options";
import { CLIENT_CATEGORY_OPTIONS, type Currency } from "@/types/billing";

export interface ClientFormState {
  name: string;
  category: string;
  contactPerson: string;
  contactRole: string;
  email: string;
  phone: string;
  whatsappPhone: string;
  billingAddress: string;
  relationshipNotes: string;
  photoData: string | null;
  currency: Currency;
  driveUrl: string;
}

export function ClientFormModal({
  mode,
  data,
  errors,
  submitting,
  onChange,
  onClearEmailError,
  onSubmit,
  onClose,
  draftAvailable,
  onRestoreDraft,
}: {
  mode: "create" | "edit";
  data: ClientFormState;
  errors: Record<string, string>;
  submitting: boolean;
  onChange: (patch: Partial<ClientFormState>) => void;
  onClearEmailError: () => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
  draftAvailable?: boolean;
  onRestoreDraft?: () => void;
}) {
  const isEdit = mode === "edit";
  const prefix = isEdit ? "edit-client" : "add-client";
  const contactIdSuffix = isEdit ? "-2" : "";

  return (
    <Dialog onClose={onClose} width={620}>
      <div className="app-dialog-header">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-accent-faint text-accent flex items-center justify-center">
            <Building className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-content-neutral-900">
              {isEdit ? "Edit Client Profile" : "Add New Client"}
            </h3>
            <p className="text-xs text-content-neutral-400">
              {isEdit
                ? "Update relationship details and default delivery location"
                : "Create a new client profile in your local directory."}
            </p>
          </div>
        </div>
        {!isEdit && draftAvailable && onRestoreDraft && (
          <DraftRestoreButton
            visible
            label="Restore"
            onRestore={onRestoreDraft}
          />
        )}
      </div>
      <form onSubmit={onSubmit} noValidate className="app-dialog-form">
        <div className="app-dialog-body">
          <div>
            <label
              htmlFor={`${prefix}-name`}
              className="block mb-1 text-content-neutral-700 font-semibold"
            >
              {isEdit ? "Client Name" : "Client / Company Name"}{" "}
              <span className="text-content-rose-500 font-bold">*</span>
            </label>
            <input
              type="text"
              id={`${prefix}-name`}
              name="name"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? `${prefix}-name-error` : undefined}
              required
              value={data.name}
              onChange={(e) => onChange({ name: e.target.value })}
              placeholder="e.g. Serendib Exports (Pvt) Ltd"
              className={`ui-field w-full px-3 py-2 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 ${
                errors.name
                  ? "border-line-rose-400 bg-surface-rose-50/20"
                  : "border-line-neutral-200"
              }`}
            />
            {errors.name && (
              <span
                id={`${prefix}-name-error`}
                className="text-content-rose-600 text-[11px] mt-1 block"
              >
                {errors.name}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`${prefix}-category`}
                className="block mb-1 text-content-neutral-700 font-semibold"
              >
                Category
              </label>
              <select
                id={`${prefix}-category`}
                value={data.category}
                onChange={(e) => onChange({ category: e.target.value })}
                className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
              >
                {isEdit &&
                  !CLIENT_CATEGORY_OPTIONS.includes(
                    data.category as (typeof CLIENT_CATEGORY_OPTIONS)[number],
                  ) &&
                  data.category && (
                    <option value={data.category}>{data.category}</option>
                  )}
                {CLIENT_CATEGORY_OPTIONS.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor={`${prefix}-currency`}
                className="block mb-1 text-content-neutral-700 font-semibold"
              >
                Billing Currency{" "}
                <span className="text-content-rose-500 font-bold">*</span>
              </label>
              <select
                id={`${prefix}-currency`}
                name={isEdit ? "currency" : undefined}
                value={data.currency}
                onChange={(e) =>
                  onChange({ currency: e.target.value as Currency })
                }
                className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
              >
                {CURRENCY_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.fullLabel}
                  </option>
                ))}
              </select>
              {isEdit && (
                <p className="text-[11px] text-content-neutral-400 mt-1">
                  Default currency for new invoices. Existing invoices keep
                  their issued currency.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`clients-content-contact-person${contactIdSuffix}`}
                className="block mb-1 text-content-neutral-700 font-semibold"
              >
                Contact Person
              </label>
              <input
                id={`clients-content-contact-person${contactIdSuffix}`}
                type="text"
                value={data.contactPerson}
                onChange={(e) => onChange({ contactPerson: e.target.value })}
                placeholder="e.g. Dilshan Perera"
                className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </div>

            <div>
              <label
                htmlFor={`clients-content-contact-role${contactIdSuffix}`}
                className="block mb-1 text-content-neutral-700 font-semibold"
              >
                Contact Role
              </label>
              <input
                id={`clients-content-contact-role${contactIdSuffix}`}
                type="text"
                value={data.contactRole}
                onChange={(e) => onChange({ contactRole: e.target.value })}
                placeholder="e.g. Managing Director"
                className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`${prefix}-email`}
                className="block mb-1 text-content-neutral-700 font-semibold"
              >
                Email Address{" "}
                <span className="text-content-rose-500 font-bold">*</span>
              </label>
              <input
                type="email"
                id={`${prefix}-email`}
                name="email"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={
                  errors.email ? `${prefix}-email-error` : undefined
                }
                required
                value={data.email}
                onChange={(e) => {
                  const email = e.target.value;
                  onChange({ email });
                  if (errors.email && !validateClientEmail(email)) {
                    onClearEmailError();
                  }
                }}
                placeholder="dilshan@serendibexports.lk"
                className="ui-field w-full px-3 py-2 rounded-xl border border-line-neutral-200 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 aria-invalid:border-line-rose-400! aria-invalid:bg-surface-rose-50/20!"
              />
              {errors.email && (
                <span
                  id={`${prefix}-email-error`}
                  className="text-content-rose-600 text-[11px] mt-1 block"
                >
                  {errors.email}
                </span>
              )}
            </div>

            <PhoneField
              label="Phone number"
              value={data.phone}
              onChange={(phone) => onChange({ phone })}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <PhoneField
              label="WhatsApp number"
              value={data.whatsappPhone}
              onChange={(whatsappPhone) => onChange({ whatsappPhone })}
            />
            <ImageUpload
              label="Client photo"
              value={data.photoData}
              onChange={(photoData) => onChange({ photoData })}
            />
            <label className="space-y-1 text-xs">
              <span>Billing address</span>
              <textarea
                className="ui-field w-full"
                rows={2}
                maxLength={1000}
                placeholder="e.g. No. 42, Galle Road, Colombo 03"
                value={data.billingAddress}
                onChange={(e) => onChange({ billingAddress: e.target.value })}
              />
            </label>
            <label className="space-y-1 text-xs">
              <span>Relationship notes</span>
              <textarea
                className="ui-field w-full"
                rows={2}
                maxLength={4000}
                value={data.relationshipNotes}
                onChange={(e) =>
                  onChange({ relationshipNotes: e.target.value })
                }
              />
            </label>
          </div>

          <div>
            <label
              htmlFor={
                isEdit
                  ? "client-delivery-location"
                  : "clients-content-google-drive-folder-link"
              }
              className="block mb-1 text-content-neutral-700 font-semibold"
            >
              {isEdit
                ? "Default Delivery Location / Drive Folder Link"
                : "Google Drive Folder Link"}
            </label>
            <input
              id={
                isEdit
                  ? "client-delivery-location"
                  : "clients-content-google-drive-folder-link"
              }
              type="url"
              value={data.driveUrl}
              onChange={(e) => onChange({ driveUrl: e.target.value })}
              placeholder="https://drive.google.com/drive/folders/..."
              className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
            {isEdit && (
              <p className="text-[11px] text-content-neutral-400 mt-1">
                Updates default delivery location for future invoices. Existing
                invoices preserve their historical delivery link and issued
                snapshot.
              </p>
            )}
          </div>
        </div>
        <div className="app-dialog-footer">
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={submitting}>
            {submitting
              ? "Saving..."
              : isEdit
                ? "Update Client Profile"
                : "Save Client"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
