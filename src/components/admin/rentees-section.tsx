"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Pencil,
  ShieldCheck,
  ShieldOff,
  UserPlus,
  X,
} from "lucide-react";
import {
  resetRenteePasswordAction,
  toggleRenteeStatusAction,
} from "@/app/actions/rentees";
import { CreateRenteeForm } from "./create-rentee-form";
import { EditRenteeModal } from "./EditRenteeModal";
import {
  buildPasscodeShareText,
  generateTenantPasscode,
  isSyntheticTenantEmail,
  type RenteeSummary,
  type UnitWithDetails,
} from "./types";

interface RenteesSectionProps {
  rentees: RenteeSummary[];
  units: UnitWithDetails[];
}

export function RenteesSection({ rentees, units }: RenteesSectionProps) {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingRentee, setEditingRentee] = useState<RenteeSummary | null>(
    null
  );

  // Per-row Reset Password state
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccessMap, setResetSuccessMap] = useState<
    Record<string, { password: string; copied: boolean }>
  >({});

  // Per-row Disable confirmation (optional unassign)
  const [disableTargetId, setDisableTargetId] = useState<string | null>(null);
  const [unassignOnDisable, setUnassignOnDisable] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  const [isMutating, startTransition] = useTransition();

  const unitsByRentee: Record<string, string[]> = {};
  for (const unit of units) {
    if (unit.rentee_id) {
      unitsByRentee[unit.rentee_id] = [
        ...(unitsByRentee[unit.rentee_id] ?? []),
        unit.unit_code,
      ];
    }
  }

  function openResetPanel(renteeId: string) {
    const primaryUnit = unitsByRentee[renteeId]?.[0] ?? null;
    setDisableTargetId(null);
    setResetTargetId(renteeId);
    setResetPassword(generateTenantPasscode(primaryUnit));
    setResetError(null);
    setRowError(null);
  }

  function handleConfirmReset(rentee: RenteeSummary) {
    setResetError(null);
    const nextPassword = resetPassword.trim();

    startTransition(async () => {
      const res = await resetRenteePasswordAction(rentee.id, nextPassword);
      if (!res.ok) {
        setResetError(res.error);
        return;
      }

      setResetSuccessMap((prev) => ({
        ...prev,
        [rentee.id]: { password: nextPassword, copied: false },
      }));
      setResetTargetId(null);
      setResetPassword("");
    });
  }

  async function handleCopyResetPasscode(rentee: RenteeSummary) {
    const record = resetSuccessMap[rentee.id];
    if (!record) return;
    const assigned = unitsByRentee[rentee.id]?.join(", ") ?? null;
    const text = buildPasscodeShareText({
      fullName: rentee.full_name,
      password: record.password,
      unitCode: assigned,
    });
    await navigator.clipboard.writeText(text);
    setResetSuccessMap((prev) => ({
      ...prev,
      [rentee.id]: { ...record, copied: true },
    }));
    setTimeout(() => {
      setResetSuccessMap((prev) => {
        const current = prev[rentee.id];
        if (!current) return prev;
        return { ...prev, [rentee.id]: { ...current, copied: false } };
      });
    }, 2000);
  }

  function handleActivate(renteeId: string) {
    setRowError(null);
    startTransition(async () => {
      const res = await toggleRenteeStatusAction(renteeId, true, false);
      if (!res.ok) {
        setRowError(res.error);
      }
    });
  }

  function openDisablePanel(renteeId: string) {
    setResetTargetId(null);
    setDisableTargetId(renteeId);
    setUnassignOnDisable(false);
    setRowError(null);
  }

  function handleConfirmDisable(renteeId: string) {
    setRowError(null);
    startTransition(async () => {
      const res = await toggleRenteeStatusAction(
        renteeId,
        false,
        unassignOnDisable
      );
      if (!res.ok) {
        setRowError(res.error);
        return;
      }
      setDisableTargetId(null);
      setUnassignOnDisable(false);
    });
  }

  return (
    <section aria-labelledby="rentees-section-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">
            Section B
          </p>
          <h2
            id="rentees-section-heading"
            className="mt-1 text-xl font-semibold tracking-tight text-ink"
          >
            Rentee Accounts &amp; Access Passwords
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            Provision password-only tenant logins, issue unique password resets,
            and activate or disable portal access while preserving all invoices.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsCreateOpen((prev) => !prev)}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          {isCreateOpen ? "Close Form" : "Create Rentee"}
        </button>
      </div>

      <CreateRenteeForm
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        units={units}
      />

      {rowError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-status-overdue-text/20 bg-status-overdue-bg px-4 py-3 text-sm text-status-overdue-text"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{rowError}</span>
        </div>
      ) : null}

      {rentees.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface px-6 py-12 text-center">
          <h3 className="mt-4 text-sm font-semibold text-ink">
            No rentee accounts provisioned yet
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted">
            Create a unique access password for your first tenant and optionally
            assign them directly to a rental unit.
          </p>
          {!isCreateOpen ? (
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-medium text-white hover:bg-accent-hover"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Create First Rentee
            </button>
          ) : null}
        </div>
      ) : (
        <div className="glass-card overflow-hidden rounded-2xl">
          <div className="hidden grid-cols-12 gap-4 border-b border-border bg-canvas/50 px-5 py-3 text-[11px] font-semibold tracking-wider text-muted uppercase md:grid">
            <div className="col-span-3">Tenant</div>
            <div className="col-span-3">Contact &amp; Access</div>
            <div className="col-span-2">Assigned Unit</div>
            <div className="col-span-1">Status</div>
            <div className="col-span-3 text-right">Actions</div>
          </div>

          <div className="divide-y divide-border">
            {rentees.map((rentee) => {
              const assignedUnits = unitsByRentee[rentee.id] ?? [];
              const primaryUnit = assignedUnits[0] ?? null;
              const isResetOpen = resetTargetId === rentee.id;
              const isDisableOpen = disableTargetId === rentee.id;
              const resetRecord = resetSuccessMap[rentee.id];
              const showEmail = !isSyntheticTenantEmail(rentee.email);

              return (
                <div key={rentee.id} className="px-5 py-4">
                  <div className="grid items-center gap-3 md:grid-cols-12 md:gap-4">
                    {/* Tenant Name */}
                    <div className="md:col-span-3">
                      <p className="text-sm font-semibold text-ink">
                        {rentee.full_name}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted tabular-nums">
                        Added {rentee.created_at.slice(0, 10)}
                      </p>
                    </div>

                    {/* Phone & Access Type (never expose @rentee.local) */}
                    <div className="min-w-0 md:col-span-3">
                      {rentee.phone ? (
                        <p className="font-mono text-xs text-ink tabular-nums">
                          {rentee.phone}
                        </p>
                      ) : (
                        <span className="inline-flex items-center rounded border border-border bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-muted">
                          No phone yet
                        </span>
                      )}
                      <p className="mt-0.5 truncate text-[11px] text-muted">
                        {showEmail ? (
                          <span className="font-mono">{rentee.email}</span>
                        ) : (
                          "Password-only portal access"
                        )}
                      </p>
                    </div>

                    {/* Assigned Unit */}
                    <div className="flex flex-wrap gap-1.5 md:col-span-2">
                      {assignedUnits.length > 0 ? (
                        assignedUnits.map((code) => (
                          <span
                            key={code}
                            className="inline-flex items-center rounded-md border border-border bg-canvas px-2 py-0.5 font-mono text-xs font-medium text-ink"
                          >
                            {code}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-muted">Unassigned</span>
                      )}
                    </div>

                    {/* Status Badge */}
                    <div className="md:col-span-1">
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${
                          rentee.is_active
                            ? "bg-status-paid-bg text-status-paid-text"
                            : "bg-status-overdue-bg text-status-overdue-text"
                        }`}
                      >
                        {rentee.is_active ? "Active" : "Disabled"}
                      </span>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 md:col-span-3 md:justify-end">
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => setEditingRentee(rentee)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-canvas px-2.5 text-xs font-medium text-ink transition-colors hover:border-accent/40 hover:text-accent disabled:opacity-50"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </button>

                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() =>
                          isResetOpen
                            ? setResetTargetId(null)
                            : openResetPanel(rentee.id)
                        }
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-canvas px-2.5 text-xs font-medium text-ink transition-colors hover:border-accent/40 hover:text-accent disabled:opacity-50"
                      >
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        Reset
                      </button>

                      {rentee.is_active ? (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() =>
                            isDisableOpen
                              ? setDisableTargetId(null)
                              : openDisablePanel(rentee.id)
                          }
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-status-overdue-text/25 bg-status-overdue-bg px-2.5 text-xs font-medium text-status-overdue-text transition-opacity hover:opacity-85 disabled:opacity-50"
                        >
                          <ShieldOff
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Disable
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => handleActivate(rentee.id)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-status-paid-text/25 bg-status-paid-bg px-2.5 text-xs font-medium text-status-paid-text transition-opacity hover:opacity-85 disabled:opacity-50"
                        >
                          <ShieldCheck
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Activate
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Post-reset copy password strip */}
                  {resetRecord ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-status-paid-text/25 bg-status-paid-bg px-3.5 py-2.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2 text-ink">
                        <span className="font-semibold text-status-paid-text">
                          New Access Password:
                        </span>
                        <code className="rounded bg-surface px-2 py-0.5 font-mono text-ink">
                          {resetRecord.password}
                        </code>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyResetPasscode(rentee)}
                          className="inline-flex h-7 items-center gap-1.5 rounded-md bg-status-paid-text px-2.5 text-xs font-medium text-white"
                        >
                          {resetRecord.copied ? (
                            <>
                              <Check className="h-3 w-3" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              Copy Password
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setResetSuccessMap((prev) => {
                              const next = { ...prev };
                              delete next[rentee.id];
                              return next;
                            })
                          }
                          aria-label="Dismiss new password"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-status-paid-text hover:bg-surface/60"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* Inline Reset Password Panel */}
                  {isResetOpen ? (
                    <div className="mt-3 rounded-lg border border-border bg-canvas/60 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-ink">
                          Issue New Access Password for {rentee.full_name}
                        </p>
                        <button
                          type="button"
                          onClick={() => setResetTargetId(null)}
                          className="text-xs text-muted hover:text-ink"
                        >
                          Cancel
                        </button>
                      </div>

                      {resetError ? (
                        <p className="mt-2 text-xs text-status-overdue-text">
                          {resetError}
                        </p>
                      ) : null}

                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          value={resetPassword}
                          onChange={(e) => setResetPassword(e.target.value)}
                          placeholder="Unique password (min. 8 characters)"
                          disabled={isMutating}
                          className="h-9 flex-1 rounded-lg border border-border bg-surface px-3 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setResetPassword(
                              generateTenantPasscode(primaryUnit)
                            )
                          }
                          disabled={isMutating}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-ink hover:border-accent/40 hover:text-accent"
                        >
                          <KeyRound
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Generate Unique
                        </button>
                        <button
                          type="button"
                          disabled={
                            isMutating || resetPassword.trim().length < 8
                          }
                          onClick={() => handleConfirmReset(rentee)}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-60"
                        >
                          {isMutating ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : null}
                          Save Password
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* Inline Disable Access Confirmation Panel */}
                  {isDisableOpen ? (
                    <div className="mt-3 rounded-lg border border-status-overdue-text/25 bg-status-overdue-bg/70 p-4">
                      <p className="text-xs font-semibold text-status-overdue-text">
                        Disable portal access for {rentee.full_name}?
                      </p>
                      <p className="mt-1 text-xs text-ink">
                        This immediately blocks login while preserving all past
                        invoices and payment history.
                      </p>

                      {assignedUnits.length > 0 ? (
                        <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-ink">
                          <input
                            type="checkbox"
                            checked={unassignOnDisable}
                            onChange={(e) =>
                              setUnassignOnDisable(e.target.checked)
                            }
                            className="h-4 w-4 rounded border-border accent-accent"
                          />
                          <span>
                            Also unassign from{" "}
                            <span className="font-mono font-medium">
                              {assignedUnits.join(", ")}
                            </span>{" "}
                            (marks unit Vacant)
                          </span>
                        </label>
                      ) : null}

                      <div className="mt-3 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setDisableTargetId(null)}
                          disabled={isMutating}
                          className="h-8 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-ink"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmDisable(rentee.id)}
                          disabled={isMutating}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-status-overdue-text px-3.5 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                        >
                          {isMutating ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : null}
                          Confirm Disable
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <EditRenteeModal
        key={editingRentee?.id ?? "closed"}
        rentee={editingRentee}
        units={units}
        onClose={() => setEditingRentee(null)}
      />
    </section>
  );
}
