"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Save,
  UserPlus,
  Wrench,
} from "lucide-react";
import { SubmitButton } from "@/components/ui/Spinner";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import { updateSystemSettingsAction } from "@/app/actions/super-admin";

interface SystemSettingsFormProps {
  initialMaintenanceMode: boolean;
  initialRegistrationsOpen: boolean;
  initialMaintenanceMessage: string;
  updatedAt: string | null;
}

export function SystemSettingsForm({
  initialMaintenanceMode,
  initialRegistrationsOpen,
  initialMaintenanceMessage,
  updatedAt,
}: SystemSettingsFormProps) {
  const [maintenanceMode, setMaintenanceMode] = useState(
    initialMaintenanceMode
  );
  const [registrationsOpen, setRegistrationsOpen] = useState(
    initialRegistrationsOpen
  );
  const [maintenanceMessage, setMaintenanceMessage] = useState(
    initialMaintenanceMessage
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      showLoading("Saving settings…", "Applying platform configuration");
      try {
        const result = await updateSystemSettingsAction({
          maintenanceMode,
          registrationsOpen,
          maintenanceMessage,
        });

        if (result.ok) {
          setFeedback({
            type: "success",
            text: result.message ?? "Settings saved.",
          });
        } else {
          setFeedback({ type: "error", text: result.error });
        }
      } finally {
        hideLoading();
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-status-overdue-text/25 bg-status-overdue-bg text-status-overdue-text"
              : "border-status-paid-text/25 bg-status-paid-bg text-status-paid-text"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      {/* Maintenance Mode Card */}
      <div className="glass-card rounded-2xl border-t-2 border-t-ink p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Wrench
              className="mt-1 h-4 w-4 shrink-0 text-[#4B5D6B]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div>
              <h2 className="text-base font-semibold text-ink">
                Maintenance Mode
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                When enabled, tenants and property owners will see a clean
                maintenance screen across <code>/portal</code> and{" "}
                <code>/owner</code>. Super Administrators can still sign in and
                manage the platform.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={maintenanceMode}
            onClick={() => setMaintenanceMode((prev) => !prev)}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
              maintenanceMode ? "bg-[#158A82]" : "bg-[#CBD5DC]"
            }`}
          >
            <span className="sr-only">Toggle maintenance mode</span>
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                maintenanceMode ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        <div className="mt-5 space-y-1.5">
          <label
            htmlFor="maintenance-message"
            className="block text-xs font-semibold text-ink"
          >
            Maintenance Notice Message
          </label>
          <textarea
            id="maintenance-message"
            rows={3}
            maxLength={500}
            value={maintenanceMessage}
            onChange={(e) => setMaintenanceMessage(e.target.value)}
            placeholder="RentCue is currently undergoing scheduled maintenance. Please check back shortly."
            className="w-full rounded-xl border border-[#CBD5DC] bg-surface p-3 text-sm text-ink placeholder:text-muted/70 focus:border-[#158A82] focus:outline-none"
          />
        </div>
      </div>

      {/* Registrations Card */}
      <div className="glass-card rounded-2xl border-t-2 border-t-ink p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <UserPlus
              className="mt-1 h-4 w-4 shrink-0 text-[#4B5D6B]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div>
              <h2 className="text-base font-semibold text-ink">
                Allow New Owner Registrations
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Controls whether prospective property owners can submit new
                self-registration requests at <code>/owner/register</code>.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={registrationsOpen}
            onClick={() => setRegistrationsOpen((prev) => !prev)}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
              registrationsOpen ? "bg-[#0F6D67]" : "bg-[#CBD5DC]"
            }`}
          >
            <span className="sr-only">Toggle owner registrations</span>
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                registrationsOpen ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="font-mono text-xs text-muted tabular-nums">
          {updatedAt
            ? `Last updated: ${new Date(updatedAt).toLocaleString("en-PH")}`
            : "Using default settings"}
        </p>

        <SubmitButton
          loading={isPending}
          loadingText="Saving controls…"
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#158A82] px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0F6D67] disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          Save Platform Controls
        </SubmitButton>
      </div>
    </form>
  );
}
