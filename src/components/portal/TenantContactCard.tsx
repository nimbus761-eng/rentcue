"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Check, Loader2, X } from "lucide-react";
import { updateOwnPhoneAction } from "@/app/actions/auth";

interface TenantContactCardProps {
  initialPhone: string | null;
}

export function TenantContactCard({ initialPhone }: TenantContactCardProps) {
  const trimmedInitial = initialPhone?.trim() || null;
  const [savedPhone, setSavedPhone] = useState<string | null>(trimmedInitial);
  const [isEditing, setIsEditing] = useState<boolean>(!trimmedInitial);
  const [phoneInput, setPhoneInput] = useState<string>(trimmedInitial ?? "");
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const isMissing = !savedPhone;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setJustSaved(false);

    const formData = new FormData();
    formData.set("phone", phoneInput);

    startTransition(async () => {
      const result = await updateOwnPhoneAction(formData);
      if ("error" in result) {
        setError(result.error);
        return;
      }

      setSavedPhone(result.phone);
      setPhoneInput(result.phone);
      setIsEditing(false);
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2500);
    });
  }

  function handleCancel() {
    setPhoneInput(savedPhone ?? "");
    setError(null);
    setIsEditing(false);
  }

  // Missing phone: compact red attention card on the left rail
  if (isMissing) {
    return (
      <section
        id="contact-information"
        aria-label="Add mobile number"
        data-hide-on-single-print="true"
        className="glass-card rounded-2xl border-[#F5C6C6] p-4 print:hidden"
      >
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-semibold text-[#B91C1C]">
            <span
              className="h-1.5 w-1.5 rounded-full bg-[#B91C1C]"
              aria-hidden="true"
            />
            Input Needed
          </span>
          <span className="text-xs font-medium text-ink">Mobile Number</span>
        </div>

        <p className="mt-1.5 text-xs text-muted">
          Add your mobile number for billing updates.
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <input
            id="rentee-phone-input"
            name="phone"
            type="tel"
            required
            disabled={isPending}
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="0917 123 4567"
            aria-label="Mobile number"
            className="h-9 w-full min-w-0 flex-1 rounded-md border border-[#B91C1C]/60 bg-surface px-2.5 font-mono text-xs text-ink tabular-nums placeholder:font-sans placeholder:text-muted/70 focus:border-[#B91C1C] focus:outline-none"
          />
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex h-9 w-full shrink-0 items-center justify-center rounded-md bg-accent px-3.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60 sm:w-auto"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              "Save"
            )}
          </button>
        </form>

        {error ? (
          <p
            role="alert"
            className="mt-2 flex items-center gap-1.5 text-xs text-[#B91C1C]"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {error}
          </p>
        ) : null}
      </section>
    );
  }

  // Saved phone: compact single-row card on the left rail
  return (
    <section
      id="contact-information"
      aria-label="Mobile number"
      data-hide-on-single-print="true"
      className="glass-card rounded-2xl px-4 py-3 print:hidden"
    >
      {!isEditing ? (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] text-muted">Mobile Number</p>
            <p className="mt-0.5 truncate font-mono text-xs font-semibold text-ink tabular-nums">
              {savedPhone}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {justSaved ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F6D67]">
                <Check className="h-3 w-3" aria-hidden="true" />
                Saved
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setPhoneInput(savedPhone);
                setError(null);
                setIsEditing(true);
              }}
              className="rounded-md border border-border bg-canvas px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:border-accent/40 hover:text-accent"
            >
              Edit
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-2">
          <p className="text-[11px] font-medium text-muted">
            Update Mobile Number
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              id="rentee-phone-input"
              name="phone"
              type="tel"
              required
              autoFocus
              disabled={isPending}
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="0917 123 4567"
              aria-label="Mobile number"
              className="h-9 w-full min-w-0 flex-1 rounded-md border border-border bg-surface px-2.5 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none sm:h-8"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex h-9 flex-1 items-center justify-center rounded-md bg-accent px-3 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-60 sm:h-8 sm:flex-none"
              >
                {isPending ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                ) : (
                  "Save"
                )}
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleCancel}
                aria-label="Cancel editing phone"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-canvas text-muted hover:text-ink sm:h-8 sm:w-8"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
          {error ? (
            <p role="alert" className="text-xs text-[#B91C1C]">
              {error}
            </p>
          ) : null}
        </form>
      )}
    </section>
  );
}
