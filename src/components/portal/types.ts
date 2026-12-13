import type { Invoice, InvoiceItem, Payment, Profile, Unit } from "@/types/database";

export type PortalProfile = Pick<Profile, "id" | "full_name" | "email" | "phone">;

export type PortalUnit = Pick<
  Unit,
  | "id"
  | "unit_code"
  | "base_monthly_rent"
  | "default_kwh_rate"
  | "last_electric_reading"
  | "rent_billing_mode"
  | "prepaid_rent_held"
  | "security_deposit_held"
>;

export interface PortalInvoice extends Invoice {
  unit: Pick<Unit, "unit_code"> | null;
  invoice_items: InvoiceItem[];
}

export interface PortalPaymentAllocation {
  id: string;
  amount: number;
  invoice_item: Pick<InvoiceItem, "id" | "description" | "item_type"> | null;
}

export interface PortalPayment extends Payment {
  invoice: Pick<Invoice, "invoice_number"> | null;
  payment_allocations: PortalPaymentAllocation[];
}
