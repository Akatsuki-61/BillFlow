"use client";

import { PhoneField } from "@/components/ui/PhoneField";
import { ImageUpload } from "@/components/ui/ImageUpload";
import { Dialog } from "@/components/ui/Dialog";

import React, { useState } from "react";
import { Users } from "@/components/icons";

import { Button } from "@/components/ui/Workspace";

import { MotionPresence } from "@/components/ui/MotionSurface";
import { useToast } from "@/context/ToastContext";
import { useVendors } from "@/lib/data/DataProvider";
import type { VendorItem } from "@/types/outsourcing";

export function VendorProfileDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const { createVendor } = useVendors();
  // Add Reusable Vendor Form States
  const [vendorName, setVendorName] = useState("");
  const [vendorService, setVendorService] = useState("");
  const [vendorIconType, setVendorIconType] =
    useState<VendorItem["iconType"]>("devops");
  const [vendorEmail, setVendorEmail] = useState("");
  const [vendorPhone, setVendorPhone] = useState("");
  const [vendorAddress, setVendorAddress] = useState("");
  const [vendorPaymentDetails, setVendorPaymentDetails] = useState("");
  const [vendorPhoto, setVendorPhoto] = useState<string | null>(null);
  const [vendorNotes, setVendorNotes] = useState("");
  const [vendorFormErrors, setVendorFormErrors] = useState<
    Record<string, string>
  >({});
  const [isSubmittingVendor, setIsSubmittingVendor] = useState(false);

  const handleAddVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setVendorFormErrors({});
    const errors: Record<string, string> = {};

    if (!vendorName.trim()) {
      errors.name = "Vendor name cannot be blank or contain only spaces";
    }
    if (!vendorService.trim()) {
      errors.service = "Primary service/specialty cannot be blank";
    }
    if (vendorEmail.trim() && !vendorEmail.includes("@")) {
      errors.email =
        "Email must contain an '@' sign (e.g. hello@colombocraft.lk)";
    }

    if (Object.keys(errors).length > 0) {
      setVendorFormErrors(errors);
      showToast("Please fix the form errors.", "error");
      return;
    }

    setIsSubmittingVendor(true);
    try {
      await createVendor({
        name: vendorName.trim(),
        service: vendorService.trim(),
        iconType: vendorIconType,
        email: vendorEmail.trim() || undefined,
        phone: vendorPhone.trim() || undefined,
        billingAddress: vendorAddress.trim() || null,
        paymentDetails: vendorPaymentDetails.trim() || null,
        photoData: vendorPhoto,
        notes: vendorNotes.trim() || undefined,
        balanceCents: 0,
        currentBalance: 0,
        status: "PENDING",
      });

      showToast("Saved reusable vendor profile");
      setVendorName("");
      setVendorService("");
      setVendorEmail("");
      setVendorPhone("");
      setVendorAddress("");
      setVendorPaymentDetails("");
      setVendorPhoto(null);
      setVendorNotes("");
      setVendorFormErrors({});
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save vendor";
      showToast(msg, "error");
    } finally {
      setIsSubmittingVendor(false);
    }
  };

  function close() {
    if (isSubmittingVendor) return;
    setVendorFormErrors({});
    onClose();
  }
  return (
    <MotionPresence>
      {open && (
        <Dialog onClose={close} width={620}>
          <div className="app-dialog-header">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-accent" />
              <h3 className="outsourcing-modal-title">
                Add Reusable Vendor Profile
              </h3>
            </div>
          </div>
          <form onSubmit={handleAddVendor} className="app-dialog-form">
            <div className="app-dialog-body">
              <div>
                <label htmlFor="vendor-profile-dialog-vendor-contractor-name" className="block text-[12px] font-semibold text-text-secondary mb-1">
                  Vendor / Contractor Name{" "}
                  <span className="text-content-rose-500 font-bold">*</span>
                </label>
                <input id="vendor-profile-dialog-vendor-contractor-name"
                  type="text"
                  placeholder="e.g. Colombo Craft Studio"
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  className="ui-field w-full text-[13px] px-3.5 py-2.5 rounded-xl border border-border-muted focus:outline-none focus:ring-2 focus:ring-focus"
                />
                {vendorFormErrors.name && (
                  <p className="text-content-rose-600 text-[11px] mt-1">
                    {vendorFormErrors.name}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="vendor-profile-dialog-primary-service-specialty" className="block text-[12px] font-semibold text-text-secondary mb-1">
                    Primary Service / Specialty{" "}
                    <span className="text-content-rose-500 font-bold">*</span>
                  </label>
                  <input id="vendor-profile-dialog-primary-service-specialty"
                    type="text"
                    placeholder="e.g. UI/UX Design & Branding"
                    value={vendorService}
                    onChange={(e) => setVendorService(e.target.value)}
                    className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                  />
                  {vendorFormErrors.service && (
                    <p className="text-content-rose-600 text-[11px] mt-1">
                      {vendorFormErrors.service}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="vendor-profile-dialog-category" className="block text-[12px] font-semibold text-text-secondary mb-1">
                    Category
                  </label>
                  <select id="vendor-profile-dialog-category"
                    value={vendorIconType}
                    onChange={(e) =>
                      setVendorIconType(
                        e.target.value as VendorItem["iconType"],
                      )
                    }
                    className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                  >
                    <option value="development">Software Development</option>
                    <option value="design">UI/UX Design</option>
                    <option value="devops">DevOps & Cloud</option>
                    <option value="legal">Legal & Compliance</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="vendor-profile-dialog-contractor-email" className="block text-[12px] font-semibold text-text-secondary mb-1">
                    Contractor Email
                  </label>
                  <input id="vendor-profile-dialog-contractor-email"
                    type="email"
                    placeholder="hello@colombocraft.lk"
                    value={vendorEmail}
                    onChange={(e) => setVendorEmail(e.target.value)}
                    className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                  />
                </div>

                <PhoneField
                  label="Vendor phone"
                  value={vendorPhone}
                  onChange={setVendorPhone}
                />
                <label className="block space-y-1 text-xs">
                  <span>Billing address</span>
                  <textarea
                    className="ui-field w-full"
                    rows={2}
                    maxLength={1000}
                    value={vendorAddress}
                    onChange={(event) => setVendorAddress(event.target.value)}
                  />
                </label>
                <ImageUpload
                  label="Vendor photo"
                  value={vendorPhoto}
                  onChange={setVendorPhoto}
                />
              </div>

              <div>
                <label htmlFor="vendor-profile-dialog-payment-bank-details-optional" className="block text-[12px] font-semibold text-text-secondary mb-1">
                  Payment / Bank Details (Optional)
                </label>
                <textarea id="vendor-profile-dialog-payment-bank-details-optional"
                  rows={3}
                  maxLength={2000}
                  placeholder="Bank name, account number, branch, SWIFT/IBAN, Wise or PayPal..."
                  value={vendorPaymentDetails}
                  onChange={(e) => setVendorPaymentDetails(e.target.value)}
                  className="ui-field w-full text-[12.5px] p-3 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                />
              </div>

              <div>
                <label htmlFor="vendor-profile-dialog-notes-capabilities-optional" className="block text-[12px] font-semibold text-text-secondary mb-1">
                  Notes & Capabilities (Optional)
                </label>
                <textarea id="vendor-profile-dialog-notes-capabilities-optional"
                  rows={2}
                  placeholder="Reliable React Native developer; fast turnaround on responsive styling."
                  value={vendorNotes}
                  onChange={(e) => setVendorNotes(e.target.value)}
                  className="ui-field w-full text-[12.5px] p-3 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                />
              </div>
            </div>
            <div className="app-dialog-footer">
              <Button variant="secondary" type="button" onClick={close}>
                Cancel
              </Button>
              <Button
                variant="primary"
                type="submit"
                disabled={isSubmittingVendor}
              >
                {isSubmittingVendor ? "Saving..." : "Save Profile"}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </MotionPresence>
  );
}
