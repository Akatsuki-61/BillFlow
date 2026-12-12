"use client";

import { useEffect, useState } from "react";
import { Bell } from "@/components/icons";
import { Button, SegmentedControl } from "@/components/ui/Workspace";
import { useToast } from "@/context/ToastContext";
import { useProfiles } from "@/context/ProfileContext";
import { useDesktop, useSettings } from "@/lib/data/DataProvider";
import type {
  FinancialDigestSummary,
  UpdateSettingsInput,
} from "@/types/settings";
import {
  NOTIFICATION_CATEGORY_META,
  NOTIFICATIONS_UPDATED_EVENT,
  getNotificationPreferences,
  setNotificationDeliveryMode,
  setNotificationPreferences,
  type NotificationCategory,
  type NotificationDeliveryMode,
  type NotificationPreferences,
} from "@/lib/notifications";

export function WorkspaceAppearance() {
  const { settings } = useSettings();
  const font = settings?.typeface ?? "inter";
  const density = settings?.layoutDensity ?? "comfortable";
  const placement = settings?.notificationPlacement ?? "bottom-right";
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.workspaceTypeface = font;
    root.dataset.workspaceDensity = density;
    root.dataset.notificationPlacement = placement;
  }, [font, density, placement]);
  return null;
}

export function AppearanceFields({
  value,
  onChange,
}: {
  value: UpdateSettingsInput;
  onChange: (patch: UpdateSettingsInput) => void;
}) {
  return (
    <section
      className="ui-card space-y-5"
      aria-labelledby="workspace-interface-heading"
    >
      <div>
        <h2 id="workspace-interface-heading" className="font-semibold">
          Workspace interface
        </h2>
        <p className="text-content-neutral-600">
          Set the text style, spacing, and position of in-app notifications.
        </p>
      </div>
      <div className="grid gap-x-5 gap-y-4 border-t border-line-neutral-200 pt-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label
            htmlFor="workspace-typeface"
            className="block text-xs font-medium"
          >
            Typeface
          </label>
          <select
            id="workspace-typeface"
            name="typeface"
            className="ui-field w-full border border-line-neutral-300 px-3.5"
            value={value.typeface ?? "inter"}
            onChange={(event) =>
              onChange({
                typeface: event.target.value as UpdateSettingsInput["typeface"],
              })
            }
          >
            <option value="inter">Inter</option>
            <option value="nunito">Nunito</option>
            <option value="jakarta">Plus Jakarta Sans</option>
            <option value="elegant-sans">Elegant Sans</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="workspace-layout-density"
            className="block text-xs font-medium"
          >
            Layout density
          </label>
          <select
            id="workspace-layout-density"
            name="layoutDensity"
            className="ui-field w-full border border-line-neutral-300 px-3.5"
            value={value.layoutDensity ?? "comfortable"}
            onChange={(event) =>
              onChange({
                layoutDensity: event.target
                  .value as UpdateSettingsInput["layoutDensity"],
              })
            }
          >
            <option value="compact">Compact</option>
            <option value="comfortable">Comfortable</option>
            <option value="spacious">Spacious</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="workspace-notification-placement"
            className="block text-xs font-medium"
          >
            Notification placement
          </label>
          <select
            id="workspace-notification-placement"
            name="notificationPlacement"
            className="ui-field w-full border border-line-neutral-300 px-3.5"
            value={value.notificationPlacement ?? "bottom-right"}
            onChange={(event) =>
              onChange({
                notificationPlacement: event.target
                  .value as UpdateSettingsInput["notificationPlacement"],
              })
            }
          >
            <option value="bottom-right">Bottom right</option>
            <option value="bottom-left">Bottom left</option>
            <option value="top-right">Top right</option>
            <option value="top-left">Top left</option>
          </select>
        </div>
      </div>
    </section>
  );
}

export function FinancialDigestSettings() {
  const { activeProfile, desktopSetup, refreshProfiles } = useProfiles();
  const { settings, updateSettings } = useSettings();
  const { isElectron } = useDesktop();
  const { showToast } = useToast();
  const [digestSummary, setDigestSummary] =
    useState<FinancialDigestSummary | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [prefsState, setPrefsState] = useState<{
    profileId?: string;
    prefs: NotificationPreferences;
  }>(() => ({
    profileId: activeProfile?.id,
    prefs: getNotificationPreferences(activeProfile?.id),
  }));
  const notificationPrefs =
    prefsState.profileId === activeProfile?.id
      ? prefsState.prefs
      : getNotificationPreferences(activeProfile?.id);
  const notificationsEnabled = desktopSetup?.notificationsEnabled === true;
  const notificationsDisabled = !notificationsEnabled;
  const notificationMode: NotificationDeliveryMode = notificationsEnabled
    ? "native"
    : "in-app";
  const isWindows =
    typeof window !== "undefined" && window.billflow?.platform === "win32";

  useEffect(() => {
    const syncPrefs = () => {
      setPrefsState({
        profileId: activeProfile?.id,
        prefs: getNotificationPreferences(activeProfile?.id),
      });
    };
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, syncPrefs);
    return () => {
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, syncPrefs);
    };
  }, [activeProfile?.id]);

  const handleToggleNotificationType = (
    category: NotificationCategory,
    enabled: boolean,
  ) => {
    const next = { ...notificationPrefs, [category]: enabled };
    setPrefsState({ profileId: activeProfile?.id, prefs: next });
    setNotificationPreferences(next, activeProfile?.id);
  };

  useEffect(() => {
    let active = true;
    void window.billflow?.digest
      ?.summary()
      .then((summary) => {
        if (active) setDigestSummary(summary);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleToggleDigest = async (enabled: boolean) => {
    try {
      await updateSettings({ digestEnabled: enabled });
      showToast(
        enabled
          ? "Morning financial digest enabled."
          : "Morning financial digest paused.",
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not update digest setting.",
        "error",
      );
    }
  };

  const handleSendTestDigest = async () => {
    if (!window.billflow?.digest?.sendTest) return;
    setIsBusy(true);
    try {
      const res = await window.billflow.digest.sendTest();
      setDigestSummary(res.summary);
      showToast(res.summary.headline);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not send digest.",
        "error",
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleChangeNotificationMode = async (
    nextMode: NotificationDeliveryMode,
  ) => {
    if (nextMode === notificationMode) return;
    if (!window.billflow) {
      setNotificationDeliveryMode(nextMode);
      return;
    }
    setIsBusy(true);
    try {
      if (nextMode === "native") {
        await window.billflow.integrations.requestNotifications();
        setNotificationDeliveryMode("native");
        await refreshProfiles();
        showToast(
          "Native OS notifications enabled. Delivery follows your system settings.",
        );
      } else {
        await window.billflow.integrations.disableNotifications?.();
        setNotificationDeliveryMode("in-app");
        await refreshProfiles();
        showToast("Switched to in-app notifications.");
      }
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not update notification mode.",
        "error",
      );
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section
      className="ui-card space-y-4"
      aria-labelledby="digest-settings-heading"
    >
      <div>
        <h2 id="digest-settings-heading" className="font-semibold">
          Notifications &amp; digest
        </h2>
        <p className="text-content-neutral-600">
          Choose between in-app toasts or native OS notifications, and manage
          your daily financial digest.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-neutral-200 pt-4">
        <div className="min-w-[200px] flex-1">
          <p className="font-medium">Notification delivery</p>
          <p className="text-xs text-content-neutral-600 mt-0.5">
            {notificationMode === "native"
              ? "BillFlow sends alerts through your device’s native notification center."
              : "Toasts appear inside BillFlow without system notification popups."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl<NotificationDeliveryMode>
            label="Notification delivery mode"
            value={notificationMode}
            onChange={(mode) => {
              if (!isBusy) void handleChangeNotificationMode(mode);
            }}
            options={[
              { value: "in-app", label: "In-app toasts" },
              { value: "native", label: "Native OS" },
            ]}
          />
          {isElectron && notificationMode === "native" && (
            <Button
              type="button"
              size="small"
              variant="secondary"
              disabled={isBusy}
              onClick={() =>
                void window.billflow?.integrations?.openNotificationSettings()
              }
            >
              {isWindows ? "Windows settings" : "System settings"}
            </Button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-neutral-200 pt-4">
        <div className="flex items-center gap-2">
          <input
            id="financial-digest-enabled"
            name="digestEnabled"
            type="checkbox"
            disabled={!isElectron || notificationsDisabled}
            checked={settings?.digestEnabled !== false}
            onChange={(event) => void handleToggleDigest(event.target.checked)}
            className="size-4 accent-accent"
          />
          <label
            htmlFor="financial-digest-enabled"
            className="!mb-0 font-medium"
          >
            Show daily financial digest
          </label>
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={!isElectron || isBusy}
          onClick={() =>
            void (notificationsDisabled
              ? handleChangeNotificationMode("native")
              : handleSendTestDigest())
          }
        >
          <Bell size={15} aria-hidden="true" />
          {notificationsDisabled
            ? "Enable native notifications"
            : "Send test notification"}
        </Button>
      </div>
      {digestSummary && (
        <div className="space-y-1 rounded-xl border border-line-neutral-200 p-3">
          <p className="font-semibold">{digestSummary.headline}</p>
          <p className="text-content-neutral-600">{digestSummary.body}</p>
        </div>
      )}

      <div className="border-t border-line-neutral-200 pt-4 space-y-3">
        <div>
          <h3 className="text-sm font-semibold">Notification preferences</h3>
          <p className="text-xs text-content-neutral-600">
            Select which notification types appear in BillFlow&apos;s notification
            bell and your device&apos;s notification center.
          </p>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {NOTIFICATION_CATEGORY_META.map((item) => (
            <label
              key={item.id}
              htmlFor={`notification-pref-${item.id}`}
              className="flex items-start gap-2.5 rounded-xl border border-line-neutral-200 p-3 cursor-pointer hover:bg-surface-neutral-50 !mb-0"
            >
              <input
                id={`notification-pref-${item.id}`}
                name={`notification-${item.id}`}
                type="checkbox"
                checked={notificationPrefs[item.id]}
                onChange={(event) =>
                  handleToggleNotificationType(item.id, event.target.checked)
                }
                className="mt-0.5 size-4 accent-accent shrink-0"
              />
              <span className="space-y-0.5">
                <span className="block text-xs font-medium text-content-neutral-950">
                  {item.label}
                </span>
                <span className="block text-[11px] text-content-neutral-600">
                  {item.description}
                </span>
              </span>
            </label>
          ))}
        </div>
      </div>
    </section>
  );
}
