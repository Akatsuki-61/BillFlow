"use client";

import type { FormEvent } from "react";
import { MessageCircle } from "@/components/icons";
import { Dialog } from "@/components/ui/Dialog";
import { PhoneField } from "@/components/ui/PhoneField";
import { Button } from "@/components/ui/Workspace";

interface VendorWhatsappPromptModalProps {
  vendorName: string;
  phone: string;
  error: string;
  isSaving: boolean;
  onPhoneChange: (val: string) => void;
  onSubmit: (e: FormEvent) => void | Promise<void>;
  onClose: () => void;
}

export function VendorWhatsappPromptModal({
  vendorName,
  phone,
  error,
  isSaving,
  onPhoneChange,
  onSubmit,
  onClose,
}: VendorWhatsappPromptModalProps) {
  return (
    <Dialog
      width={480}
      onClose={() => {
        if (!isSaving) onClose();
      }}
    >
      <form className="app-dialog-form" onSubmit={onSubmit}>
        <div className="app-dialog-header">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-emerald-500" />
            <h3 className="outsourcing-modal-title">
              Please enter WhatsApp number
            </h3>
          </div>
        </div>
        <div className="app-dialog-body">
          <div className="app-dialog-section space-y-3 p-5 text-xs">
            <p className="text-sm text-content-neutral-600">
              No WhatsApp mobile number is saved for{" "}
              <strong className="text-content-neutral-950">{vendorName}</strong>
              . Please enter their WhatsApp number with country code to
              continue.
            </p>
            <PhoneField
              label="Vendor WhatsApp number"
              value={phone}
              onChange={onPhoneChange}
            />
            {error && (
              <p role="alert" className="text-xs text-content-rose-600">
                {error}
              </p>
            )}
          </div>
        </div>
        <div className="app-dialog-footer">
          <Button
            variant="secondary"
            type="button"
            disabled={isSaving}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={isSaving}>
            {isSaving ? "Opening..." : "Save & Send on WhatsApp"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
