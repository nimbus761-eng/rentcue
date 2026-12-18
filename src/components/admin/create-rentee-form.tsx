"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  X,
} from "lucide-react";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import { createRenteeAccountAction } from "@/app/actions/rentees";
import {
  buildPasscodeShareText,
  generateTenantPasscode,
  type UnitWithDetails,
} from "./types";

interface CreateRenteeFormProps {
  isOpen: boolean;
  onClose: () => void;
  units: UnitWithDetails[];
}

interface ProvisionedAccess {
  fullName: string;
  password: string;
  unitCode: string | null;
  note?: string;
}

export function CreateRenteeForm({
  isOpen,
  onClose,
  units,
}: CreateRenteeFormProps) {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [unitId, setUnitId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(true);
  const [copiedDraft, setCopiedDraft] = useState(false);
  const [copiedSaved, setCopiedSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [provisioned, setProvisioned] = useState<ProvisionedAccess | null>(
    null
  );
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  if (!isOpen && !provisioned) return null;

  const selectedUnitCode =
    units.find((u) => u.id === unitId)?.unit_code ?? null;

  // Show vacant units first for quick assignment
  const sortedUnits = [...units].sort((a, b) => {
    const aVacant = a.rentee_id === null ? 0 : 1;
    const bVacant = b.rentee_id === null ? 0 : 1;
    if (aVacant !== bVacant) return aVacant - bVacant;
    return a.unit_code.localeCompare(b.unit_code);
  });

  function handleGeneratePasscode() {
    setPassword(generateTenantPasscode(selectedUnitCode));
    setShowPassword(true);
  }

  async function handleCopyDraft() {
    if (!password.trim()) return;
    const text = buildPasscodeShareText({
      fullName: fullName.trim() || undefined,
      password: password.trim(),
      unitCode: selectedUnitCode,
    });
    await navigator.clipboard.writeText(text);
    setCopiedDraft(true);
    setTimeout(() => setCopiedDraft(false), 2000);
  }

  async function handleCopyProvisioned() {
    if (!provisioned) return;
    const text = buildPasscodeShareText(provisioned);
    await navigator.clipboard.writeText(text);
    setCopiedSaved(true);
    setTimeout(() => setCopiedSaved(false), 2000);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setProvisioned(null);

    const submittedPassword = password.trim();
    const submittedUnitCode = selectedUnitCode;

    startTransition(async () => {
      showLoading("Creating tenant…", "Provisioning portal access credentials");
      try {
        const result = await createRenteeAccountAction({
          fullName,
          password: submittedPassword,
          phone: phone || null,
          unitId: unitId || null,
        });

        if (!result.ok) {
          setError(result.error);
          return;
        }

        setProvisioned({
          fullName: result.data?.fullName ?? fullName.trim(),
          password: submittedPassword,
          unitCode: submittedUnitCode,
          note: result.message,
        });

        setFullName("");
        setPhone("");
        setUnitId("");
        setPassword("");
      } finally {
        hideLoading();
      }
    });
  }

  return (
    <div className="space-y-4">
      {provisioned ? (
        <div className="rounded-xl border border-status-paid-text/25 bg-status-paid-bg p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-status-paid-text"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-status-paid-text">
                  Tenant Access Password Provisioned
                </p>
                <p className="mt-0.5 text-xs text-ink">
                  {provisioned.note ??
                    `Access created for ${provisioned.fullName}.`}{" "}
                  Copy and send this password now—plaintext passwords are never
                  stored.
                </p>
                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 rounded-lg border border-status-paid-text/20 bg-surface px-3.5 py-2.5 font-mono text-xs text-ink">
                  <span>
                    <strong className="font-sans text-muted">Tenant:</strong>{" "}
                    {provisioned.fullName}
                  </span>
                  {provisioned.unitCode ? (
                    <span>
                      <strong className="font-sans text-muted">Unit:</strong>{" "}
                      {provisioned.unitCode}
                    </span>
                  ) : null}
                  <span>
                    <strong className="font-sans text-muted">
                      Access Password:
                    </strong>{" "}
                    {provisioned.password}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyProvisioned}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-status-paid-text px-3.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
              >
                {copiedSaved ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy Password
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setProvisioned(null)}
                aria-label="Dismiss provisioned password banner"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-status-paid-text/20 bg-surface text-status-paid-text"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isOpen ? (
        <div className="rounded-xl border border-border bg-surface p-6">
          <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
            <div>
              <p className="eyebrow">
                Password-Only Tenant Access
              </p>
              <h3 className="mt-1 text-base font-semibold text-ink">
                Create Rentee Account
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                No email required—tenants enter their unique access password
                directly on the Tenant Portal tab.
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              aria-label="Close create rentee form"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-canvas text-muted transition-colors hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-status-overdue-text/20 bg-status-overdue-bg px-3.5 py-2.5 text-sm text-status-overdue-text"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="rentee-fullname"
                  className="block text-xs font-medium text-ink"
                >
                  Tenant Name
                </label>
                <input
                  id="rentee-fullname"
                  type="text"
                  required
                  disabled={isPending}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Elena Reyes"
                  className="h-10 w-full rounded-lg border border-border bg-canvas/40 px-3 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:bg-surface focus:ring-1 focus:ring-accent focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="rentee-unit"
                  className="block text-xs font-medium text-ink"
                >
                  Unit Assignment (Optional)
                </label>
                <select
                  id="rentee-unit"
                  disabled={isPending}
                  value={unitId}
                  onChange={(e) => setUnitId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-canvas/40 px-3 text-sm text-ink focus:border-accent focus:bg-surface focus:ring-1 focus:ring-accent focus:outline-none"
                >
                  <option value="">Unassigned for now</option>
                  {sortedUnits.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.unit_code}
                      {unit.rentee
                        ? ` (Currently: ${unit.rentee.full_name})`
                        : " (Vacant)"}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="rentee-phone"
                  className="block text-xs font-medium text-ink"
                >
                  Phone (Optional)
                </label>
                <input
                  id="rentee-phone"
                  type="tel"
                  disabled={isPending}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0917-555-0142"
                  className="h-10 w-full rounded-lg border border-border bg-canvas/40 px-3 font-mono text-sm text-ink tabular-nums placeholder:text-muted/70 focus:border-accent focus:bg-surface focus:ring-1 focus:ring-accent focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="rentee-password"
                className="block text-xs font-medium text-ink"
              >
                Login Password (unique per tenant · min. 8 characters)
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <input
                    id="rentee-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    disabled={isPending}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="e.g. UNIT101-8K4P"
                    className="h-10 w-full rounded-lg border border-border bg-canvas/40 pr-10 pl-3 font-mono text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:bg-surface focus:ring-1 focus:ring-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-canvas hover:text-ink"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleGeneratePasscode}
                    disabled={isPending}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-canvas px-3.5 text-xs font-medium text-ink transition-colors hover:border-accent/40 hover:text-accent"
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    Generate Unique Password
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyDraft}
                    disabled={isPending || !password.trim()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-canvas px-3.5 text-xs font-medium text-ink transition-colors hover:border-accent/40 hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {copiedDraft ? (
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
                        Copy Password
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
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
                    Provisioning Access...
                  </>
                ) : (
                  "Create Rentee Account"
                )}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
