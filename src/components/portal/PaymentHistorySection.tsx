import { formatReadableDate } from "@/lib/billing-utils";
import { formatPHP } from "@/lib/format";
import type { PortalPayment } from "./types";

interface PaymentHistorySectionProps {
  payments: PortalPayment[];
}

function cleanCoveredName(description: string, itemType?: string): string {
  if (itemType === "electricity") {
    const stripped = description
      .replace(/\s*\([^)]*kWh[^)]*\)\s*/gi, "")
      .replace(/^Electricity Usage$/i, "Electricity")
      .trim();
    return stripped || "Electricity";
  }
  return description;
}

export function PaymentHistorySection({
  payments,
}: PaymentHistorySectionProps) {
  return (
    <section
      aria-labelledby="portal-payments-heading"
      data-hide-on-single-print="true"
      className="space-y-3 print:hidden"
    >
      <h2
        id="portal-payments-heading"
        className="text-base font-semibold tracking-tight text-ink"
      >
        Payment History
      </h2>

      {payments.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface px-6 py-8 text-center">
          <p className="text-sm font-medium text-ink">No payments yet</p>
          <p className="mt-1 text-xs text-muted">
            Your recorded payments will appear here.
          </p>
        </div>
      ) : (
        <div className="glass-card divide-y divide-border overflow-hidden rounded-2xl">
          {payments.map((payment) => {
            const coveredItems = (payment.payment_allocations ?? [])
              .map((a) =>
                a.invoice_item
                  ? cleanCoveredName(
                    a.invoice_item.description,
                    a.invoice_item.item_type
                  )
                  : null
              )
              .filter((d): d is string => Boolean(d));

            const summaryParts = [
              coveredItems.length > 0
                ? coveredItems.join(", ")
                : (payment.invoice?.invoice_number ?? "Statement Payment"),
              payment.payment_method,
              payment.reference_no ? `Ref ${payment.reference_no}` : null,
            ].filter(Boolean);

            return (
              <div
                key={payment.id}
                className="flex flex-col justify-between gap-1 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-4 sm:px-6"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-mono text-xs font-medium text-ink tabular-nums">
                    {formatReadableDate(payment.paid_at.slice(0, 10))}
                  </p>
                  <p className="text-xs break-words text-muted">
                    {summaryParts.join(" • ")}
                  </p>
                </div>

                <span className="shrink-0 font-mono text-sm font-semibold text-[#0F6D67] tabular-nums">
                  {formatPHP(payment.amount)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
