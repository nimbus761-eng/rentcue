import type {
  Invoice,
  InvoiceItem,
  Payment,
  Profile,
  Unit,
  UnitRecurringCharge,
} from "@/types/database";

export type RenteeSummary = Pick<
  Profile,
  "id" | "full_name" | "email" | "phone" | "is_active" | "created_at"
>;

export interface UnitWithDetails extends Unit {
  rentee: RenteeSummary | null;
  unit_recurring_charges: UnitRecurringCharge[];
}

export interface InvoiceWithDetails extends Invoice {
  unit: Pick<
    Unit,
    "id" | "unit_code" | "default_kwh_rate" | "last_electric_reading_date"
  > | null;
  rentee: Pick<Profile, "id" | "full_name" | "email" | "phone"> | null;
  invoice_items: InvoiceItem[];
  payments: Payment[];
}

const PASSCODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomIndex(max: number): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % max;
}

function randomCode(length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += PASSCODE_ALPHABET[randomIndex(PASSCODE_ALPHABET.length)];
  }
  return out;
}

export function isSyntheticTenantEmail(
  email: string | null | undefined
): boolean {
  return Boolean(email && email.toLowerCase().endsWith("@rentee.local"));
}

export function generateTenantPasscode(unitCode?: string | null): string {
  const cleanedPrefix = (unitCode ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);

  if (cleanedPrefix.length >= 3) {
    const suffixLength = Math.max(4, 10 - cleanedPrefix.length);
    return `${cleanedPrefix}-${randomCode(suffixLength)}`;
  }

  return `${randomCode(5)}-${randomCode(5)}`;
}

export function buildPasscodeShareText(params: {
  fullName?: string;
  password: string;
  unitCode?: string | null;
}): string {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "/";
  const lines = [
    "RentCue Tenant Portal Access",
    params.fullName ? `Tenant: ${params.fullName}` : null,
    params.unitCode ? `Unit: ${params.unitCode}` : null,
    `Portal URL: ${origin}`,
    `Access Password: ${params.password}`,
  ].filter(Boolean);
  return lines.join("\n");
}
