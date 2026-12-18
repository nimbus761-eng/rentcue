"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Trash2,
  X,
} from "lucide-react";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import {
  deleteRenteeAction,
  updateRenteeAction,
} from "@/app/actions/rentees";
import {
  buildPasscodeShareText,
  generateTenantPasscode,
  type RenteeSummary,
  type UnitWithDetails,
} from "./types";

interface EditRenteeModalProps {
  rentee: RenteeSummary | null;
  units: UnitWithDetails[];
  onClose: () => void;
}

export function EditRenteeModal({
  rentee,
  units,
  onClose,
}: EditRenteeModalProps) {
  const currentUnit = rentee
    ? (units.find((u) => u.rentee_id === rentee.id) ?? null)
    : null;

  const [fullName, setFullName] = useState(rentee?.full_name ?? "");
  const [phone, setPhone] = useState(rentee?.phone ?? "");
  const [unitId, setUnitId] = useState(currentUnit?.id ?? "unassigned");
  const [isActive, setIsActive] = useState(rentee?.is_active ?? true);
  const [newPassword, setNewPassword] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  if (!rentee) return null;

  const selectedUnitCode =
    units.find((u) => u.id === unitId)?.unit_code ?? null;

  function handleGenerate() {
    setNewPassword(generateTenantPasscode(selectedUnitCode));
  }

  async function handleCopy() {
    if (!newPassword.trim()) return;
    const text = buildPasscodeShareText({
      fullName: fullName.trim() || rentee?.full_name,
      password: newPassword.trim(),
      unitCode: selectedUnitCode,
    });
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!rentee) return;
    setError(null);

    startTransition(async () => {
      showLoading("Saving tenant…", "Updating account details and unit assignment");
      try {
        const res = await updateRenteeAction({
          renteeId: rentee.id,
          fullName,
          phone: phone.trim() || null,
          unitId: unitId === "unassigned" ? null : unitId,
          isActive,
          newPassword: newPassword.trim() || null,
        });

        if (!res.ok) {
          setError(res.error);
          return;
        }

        onClose();
      } finally {
        hideLoading();
      }
    });
  }

  function handleDelete() {
    if (!rentee) return;
    setError(null);

    startTransition(async () => {
      showLoading("Removing tenant…", "Deleting tenant account");
      try {
        const res = await deleteRenteeAction(rentee.id);
        if (!res.ok) {
          setError(res.error);
          setConfirmDelete(false);
          return;
        }
        onClose();
      } finally {
        hideLoading();
      }
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-rentee-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
    >
      <div className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto scroll-smooth rounded-xl border border-border bg-surface shadow-lg">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-border bg-surface px-4 py-4 sm:px-6">
          <div>
            <p className="eyebrow">
              Edit Account
            </p>
            <h3
              id="edit-rentee-title"
              className="mt-0.5 text-base font-semibold text-ink"
            >
              Edit Rentee — {rentee.full_name}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close edit rentee modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-canvas text-muted hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 px-4 py-4 sm:px-6 sm:py-5">
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-status-overdue-text/20 bg-status-overdue-bg px-3.5 py-2.5 text-xs text-status-overdue-text"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-rentee-name"
                className="block text-xs font-medium text-ink"
              >
                Full Name
              </label>
              <input
                id="edit-rentee-name"
                type="text"
                required
                disabled={isPending}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="h-10 w-full rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] px-3 text-sm text-[#1B2633] focus:border-[#158A82] focus:ring-1 focus:ring-accent focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-rentee-phone"
                className="block text-xs font-medium text-ink"
              >
                Phone (Optional)
              </label>
              <input
                id="edit-rentee-phone"
                type="tel"
                disabled={isPending}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0917-555-0142"
                className="h-10 w-full rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] px-3 font-mono text-sm text-[#1B2633] tabular-nums placeholder:text-[#4B5D6B]/70 focus:border-[#158A82] focus:ring-1 focus:ring-accent focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-rentee-unit"
                className="block text-xs font-medium text-ink"
              >
                Assigned Unit / Space
              </label>
              <select
                id="edit-rentee-unit"
                disabled={isPending}
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                className="h-10 w-full rounded-lg border-[1.5px] border-[#CBD5DC] bg-[#FFFFFF] px-3 text-sm text-[#1B2633] focus:border-[#158A82] focus:ring-1 focus:ring-accent focus:outline-none"
              >
                <option value="unassigned">Unassigned</option>
                {units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.unit_code}
                    {unit.rentee && unit.rentee.id !== rentee.id
                      ? ` (Currently: ${unit.rentee.full_name})`
                      : unit.rentee_id === rentee.id
                        ? " (Current)"
                        : " (Vacant)"}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end pb-1.5">
              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-canvas/40 px-3.5 py-2.5 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={isActive}
                  disabled={isPending}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-border accent-accent"
                />
                <span>
                  Portal Access Active{" "}
                  <span className="font-normal text-muted">
                    ({isActive ? "Active" : "Disabled"})
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div className="space-y-1.5 border-t border-border pt-4">
            <label
              htmlFor="edit-rentee-password"
              className="block text-xs font-medium text-ink"
            >
              New Access Password (Optional — leave blank to keep current)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="edit-rentee-password"
                type="text"
                minLength={8}
                disabled={isPending}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Leave blank to keep existing password"
                className="h-9 flex-1 rounded-lg border border-border bg-canvas/40 px-3 font-mono text-xs text-ink placeholder:font-sans placeholder:text-muted/70 focus:border-accent focus:bg-surface focus:outline-none"
              />
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={isPending}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-border bg-canvas px-2.5 text-xs font-medium text-ink hover:border-accent/40 hover:text-accent"
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  Generate
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={isPending || !newPassword.trim()}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-border bg-canvas px-2.5 text-xs font-medium text-ink hover:border-accent/40 hover:text-accent disabled:opacity-50"
                >
                  {copied ? (
                    <>
                      <Check
                        className="h-3.5 w-3.5 text-status-paid-text"
                        aria-hidden="true"
                      />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Safe Delete Section */}
          <div className="rounded-lg border border-border bg-canvas/40 p-3.5">
            {confirmDelete ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-status-overdue-text">
                  Permanently delete {rentee.full_name}?
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setConfirmDelete(false)}
                    className="h-7 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-ink"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleDelete}
                    className="inline-flex h-7 items-center gap-1 rounded-md bg-status-overdue-text px-2.5 text-xs font-medium text-white"
                  >
                    Confirm Delete
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] text-muted">
                  Only accounts with zero statements or payments can be deleted.
                </p>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-status-overdue-text/25 bg-status-overdue-bg px-2.5 text-[11px] font-medium text-status-overdue-text hover:opacity-85"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Delete Rentee
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-border pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="h-9 rounded-lg border border-border bg-canvas px-4 text-xs font-medium text-ink hover:border-ink/30"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-4 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {isPending ? (
                <>
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
