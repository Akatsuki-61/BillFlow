"use client";

import React, { useState } from "react";
import { Users } from "@/components/icons";
import { Dialog } from "@/components/ui/Dialog";
import { ImageUpload } from "@/components/ui/ImageUpload";
import { MotionPresence } from "@/components/ui/MotionSurface";
import { PhoneField } from "@/components/ui/PhoneField";
import { Button } from "@/components/ui/Workspace";
import { useToast } from "@/context/ToastContext";
import { useVendors } from "@/lib/data/DataProvider";
import type { VendorItem } from "@/types/outsourcing";

interface VendorDraft {
  name: string;
  service: string;
  iconType: VendorItem["iconType"];
  email: string;
  phone: string;
  billingAddress: string;
  paymentDetails: string;
  photoData: string | null;
  notes: string;
}

function toDraft(vendor?: VendorItem | null): VendorDraft {
  return {
    name: vendor?.name ?? "",
    service: vendor?.service ?? "",
    iconType: vendor?.iconType ?? "devops",
    email: vendor?.email ?? "",
    phone: vendor?.phone ?? "",
    billingAddress: vendor?.billingAddress ?? "",
    paymentDetails: vendor?.paymentDetails ?? "",
    photoData: vendor?.photoData ?? null,
    notes: vendor?.notes ?? "",
  };
}

export function VendorProfileDialog({
  open,
  vendor = null,
  onClose,
  onSaved,
}: {
  open: boolean;
  vendor?: VendorItem | null;
  onClose: () => void;
  onSaved?: (saved: VendorItem) => void;
}) {
  const { showToast } = useToast();
  const { createVendor, updateVendor } = useVendors();
  const isEdit = Boolean(vendor);

  const syncKey = `${open}:${vendor?.id ?? "new"}`;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  const [draft, setDraft] = useState<VendorDraft>(() => toDraft(vendor));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    if (open) {
      setDraft(toDraft(vendor));
      setErrors({});
    }
  }

  const update = (patch: Partial<VendorDraft>) =>
    setDraft((prev) => ({ ...prev, ...patch }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    const nextErrors: Record<string, string> = {};

    if (!draft.name.trim()) {
      nextErrors.name = "Vendor name cannot be blank or contain only spaces";
    }
    if (!draft.service.trim()) {
      nextErrors.service = "Primary service/specialty cannot be blank";
    }
    if (draft.email.trim() && !draft.email.includes("@")) {
      nextErrors.email =
        "Email must contain an '@' sign (e.g. hello@colombocraft.lk)";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      showToast("Please fix the form errors.", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      if (vendor) {
        const updated = await updateVendor(vendor.id, {
          name: draft.name.trim(),
          service: draft.service.trim(),
          iconType: draft.iconType,
          email: draft.email.trim() || null,
          phone: draft.phone.trim() || null,
          billingAddress: draft.billingAddress.trim() || null,
          paymentDetails: draft.paymentDetails.trim() || null,
          notes: draft.notes.trim() || null,
          photoData: draft.photoData ?? null,
        });
        showToast("Vendor details saved.");
        onSaved?.(updated);
      } else {
        const created = await createVendor({
          name: draft.name.trim(),
          service: draft.service.trim(),
          iconType: draft.iconType,
          email: draft.email.trim() || undefined,
          phone: draft.phone.trim() || undefined,
          billingAddress: draft.billingAddress.trim() || null,
          paymentDetails: draft.paymentDetails.trim() || null,
          photoData: draft.photoData,
          notes: draft.notes.trim() || undefined,
          balanceCents: 0,
          currentBalance: 0,
          status: "PENDING",
        });
        showToast("Saved reusable vendor profile");
        setDraft(toDraft(null));
        onSaved?.(created);
      }
      setErrors({});
      onClose();
    } catch (err: unknown) {
      showToast(
        err instanceof Error
          ? err.message
          : isEdit
            ? "Could not update the vendor."
            : "Failed to save vendor",
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  function close() {
    if (isSubmitting) return;
    setErrors({});
    onClose();
  }

  return (
    <MotionPresence>
      {open && (
        <Dialog onClose={close} width={620}>
          <div className="app-dialog-header">
            <div className="flex items-center gap-2">
              {!isEdit && <Users className="w-4 h-4 text-accent" />}
              <h3 className={isEdit ? undefined : "outsourcing-modal-title"}>
                {isEdit ? "Edit vendor details" : "Add Reusable Vendor Profile"}
              </h3>
            </div>
          </div>
          <form onSubmit={handleSubmit} className="app-dialog-form">
            <div className="app-dialog-body">
              <div>
                <label
                  htmlFor="vendor-profile-dialog-vendor-contractor-name"
                  className="block text-[12px] font-semibold text-text-secondary mb-1"
                >
                  Vendor / Contractor Name{" "}
                  <span className="text-content-rose-500 font-bold">*</span>
                </label>
                <input
                  id="vendor-profile-dialog-vendor-contractor-name"
                  type="text"
                  maxLength={120}
                  placeholder="e.g. Colombo Craft Studio"
                  value={draft.name}
                  onChange={(e) => update({ name: e.target.value })}
                  className="ui-field w-full text-[13px] px-3.5 py-2.5 rounded-xl border border-border-muted focus:outline-none focus:ring-2 focus:ring-focus"
                />
                {errors.name && (
                  <p className="text-content-rose-600 text-[11px] mt-1">
                    {errors.name}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="vendor-profile-dialog-primary-service-specialty"
                    className="block text-[12px] font-semibold text-text-secondary mb-1"
                  >
                    Primary Service / Specialty{" "}
                    <span className="text-content-rose-500 font-bold">*</span>
                  </label>
                  <input
                    id="vendor-profile-dialog-primary-service-specialty"
                    type="text"
                    maxLength={160}
                    placeholder="e.g. UI/UX Design & Branding"
                    value={draft.service}
                    onChange={(e) => update({ service: e.target.value })}
                    className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                  />
                  {errors.service && (
                    <p className="text-content-rose-600 text-[11px] mt-1">
                      {errors.service}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="vendor-profile-dialog-category"
                    className="block text-[12px] font-semibold text-text-secondary mb-1"
                  >
                    Category
                  </label>
                  <select
                    id="vendor-profile-dialog-category"
                    value={draft.iconType}
                    onChange={(e) =>
                      update({
                        iconType: e.target.value as VendorItem["iconType"],
                      })
                    }
                    className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                  >
                    <option value="development">Software Development</option>
                    <option value="design">UI/UX Design</option>
                    <option value="devops">DevOps &amp; Cloud</option>
                    <option value="legal">Legal &amp; Compliance</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="vendor-profile-dialog-contractor-email"
                    className="block text-[12px] font-semibold text-text-secondary mb-1"
                  >
                    Contractor Email
                  </label>
                  <input
                    id="vendor-profile-dialog-contractor-email"
                    type="email"
                    maxLength={120}
                    placeholder="hello@colombocraft.lk"
                    value={draft.email}
                    onChange={(e) => update({ email: e.target.value })}
                    className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                  />
                  {errors.email && (
                    <p className="text-content-rose-600 text-[11px] mt-1">
                      {errors.email}
                    </p>
                  )}
                </div>

                <PhoneField
                  label="Vendor phone"
                  value={draft.phone}
                  onChange={(phone) => update({ phone })}
                />
                <label className="block space-y-1 text-xs">
                  <span>Billing address</span>
                  <textarea
                    className="ui-field w-full"
                    rows={2}
                    maxLength={1000}
                    value={draft.billingAddress}
                    onChange={(event) =>
                      update({ billingAddress: event.target.value })
                    }
                  />
                </label>
                <ImageUpload
                  label="Vendor photo"
                  value={draft.photoData}
                  onChange={(photoData) => update({ photoData })}
                />
              </div>

              <div>
                <label
                  htmlFor="vendor-profile-dialog-payment-bank-details-optional"
                  className="block text-[12px] font-semibold text-text-secondary mb-1"
                >
                  {isEdit
                    ? "Payment / Bank Details"
                    : "Payment / Bank Details (Optional)"}
                </label>
                <textarea
                  id="vendor-profile-dialog-payment-bank-details-optional"
                  rows={3}
                  maxLength={2000}
                  placeholder="Bank name, account number, branch, SWIFT/IBAN, Wise or PayPal..."
                  value={draft.paymentDetails}
                  onChange={(e) => update({ paymentDetails: e.target.value })}
                  className="ui-field w-full text-[12.5px] p-3 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                />
              </div>

              <div>
                <label
                  htmlFor="vendor-profile-dialog-notes-capabilities-optional"
                  className="block text-[12px] font-semibold text-text-secondary mb-1"
                >
                  {isEdit
                    ? "Notes & Capabilities"
                    : "Notes & Capabilities (Optional)"}
                </label>
                <textarea
                  id="vendor-profile-dialog-notes-capabilities-optional"
                  rows={2}
                  maxLength={1000}
                  placeholder="Reliable React Native developer; fast turnaround on responsive styling."
                  value={draft.notes}
                  onChange={(e) => update({ notes: e.target.value })}
                  className="ui-field w-full text-[12.5px] p-3 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                />
              </div>
            </div>
            <div className="app-dialog-footer">
              <Button variant="secondary" type="button" onClick={close}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={isSubmitting}>
                {isSubmitting
                  ? "Saving..."
                  : isEdit
                    ? "Save vendor"
                    : "Save Profile"}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </MotionPresence>
  );
}
