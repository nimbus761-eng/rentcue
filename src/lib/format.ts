const phpCurrencyFormatter = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const phpRateFormatter = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

const meterFormatter = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatPHP(amount: number | string | null | undefined): string {
  const numeric = typeof amount === "string" ? Number(amount) : (amount ?? 0);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  return `₱${phpCurrencyFormatter.format(safe)}`;
}

export function formatKwhRate(
  rate: number | string | null | undefined
): string {
  const numeric = typeof rate === "string" ? Number(rate) : (rate ?? 0);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  return `₱${phpRateFormatter.format(safe)}/kWh`;
}

export function formatMeterReading(
  reading: number | string | null | undefined
): string {
  const numeric = typeof reading === "string" ? Number(reading) : (reading ?? 0);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  return `${meterFormatter.format(safe)} kWh`;
}

export function formatShortDate(dateValue: string | Date): string {
  const date = typeof dateValue === "string" ? new Date(dateValue) : dateValue;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toISOString().slice(0, 10);
}
