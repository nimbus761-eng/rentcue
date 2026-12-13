export type UserRole = "admin" | "rentee";

export type InvoiceStatus = "draft" | "unpaid" | "partial" | "paid" | "overdue";

export type InvoiceItemType =
  | "base_rent"
  | "electricity"
  | "recurring"
  | "custom";

export type UnitBillingMode = "prepaid" | "postpaid";

export type ItemBillingMode = "prepaid" | "postpaid" | "one_time";

export type ConsumptionMode = "meter_readings" | "direct_kwh";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  passcode_hash: string | null;
  created_at: string;
}

export interface Unit {
  id: string;
  unit_code: string;
  rentee_id: string | null;
  base_monthly_rent: number;
  default_kwh_rate: number | null;
  last_electric_reading: number;
  last_electric_reading_date: string | null;
  rent_due_day: number | null;
  rent_billing_mode: UnitBillingMode;
  prepaid_rent_held: number;
  security_deposit_held: number;
  created_at: string;
}

export interface UnitRecurringCharge {
  id: string;
  unit_id: string;
  label: string;
  amount: number;
  is_active: boolean;
  due_day: number | null;
  billing_mode: UnitBillingMode;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  unit_id: string;
  rentee_id: string;
  billing_period_start: string;
  billing_period_end: string;
  due_date: string;
  total_amount: number;
  amount_paid: number;
  status: InvoiceStatus;
  has_pending_items: boolean;
  notes: string | null;
  created_at: string;
}

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  item_type: InvoiceItemType;
  description: string;
  prev_reading: number | null;
  curr_reading: number | null;
  prev_reading_date: string | null;
  curr_reading_date: string | null;
  consumption: number | null;
  consumption_mode: ConsumptionMode;
  unit_rate: number | null;
  amount: number;
  due_date: string | null;
  is_pending_meter: boolean;
  billing_mode: ItemBillingMode;
  coverage_period: string | null;
  amount_paid: number;
  is_paid: boolean;
  paid_at: string | null;
}

export interface PaymentAllocation {
  id: string;
  payment_id: string;
  invoice_item_id: string;
  amount: number;
}

export interface Payment {
  id: string;
  invoice_id: string;
  rentee_id: string;
  amount: number;
  payment_method: string;
  reference_no: string | null;
  paid_at: string;
}

export interface UtilityRate {
  id: string;
  billing_month: string;
  rate_per_kwh: number;
  effective_label: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

type TableRow<T> = { [K in keyof T]: T[K] };

export type ProfileInsert = {
  id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  role?: UserRole;
  is_active?: boolean;
  passcode_hash?: string | null;
  created_at?: string;
};

export type ProfileUpdate = Partial<Omit<ProfileInsert, "id">>;

export type UnitInsert = {
  id?: string;
  unit_code: string;
  rentee_id?: string | null;
  base_monthly_rent?: number;
  default_kwh_rate?: number | null;
  last_electric_reading?: number;
  last_electric_reading_date?: string | null;
  rent_due_day?: number | null;
  rent_billing_mode?: UnitBillingMode;
  prepaid_rent_held?: number;
  security_deposit_held?: number;
  created_at?: string;
};

export type UnitUpdate = Partial<Omit<UnitInsert, "id">>;

export type UnitRecurringChargeInsert = {
  id?: string;
  unit_id: string;
  label: string;
  amount: number;
  is_active?: boolean;
  due_day?: number | null;
  billing_mode?: UnitBillingMode;
};

export type UnitRecurringChargeUpdate = Partial<
  Omit<UnitRecurringChargeInsert, "id">
>;

export type InvoiceInsert = {
  id?: string;
  invoice_number: string;
  unit_id: string;
  rentee_id: string;
  billing_period_start: string;
  billing_period_end: string;
  due_date: string;
  total_amount?: number;
  amount_paid?: number;
  status?: InvoiceStatus;
  has_pending_items?: boolean;
  notes?: string | null;
  created_at?: string;
};

export type InvoiceUpdate = Partial<Omit<InvoiceInsert, "id">>;

export type InvoiceItemInsert = {
  id?: string;
  invoice_id: string;
  item_type: InvoiceItemType;
  description: string;
  prev_reading?: number | null;
  curr_reading?: number | null;
  prev_reading_date?: string | null;
  curr_reading_date?: string | null;
  consumption?: number | null;
  consumption_mode?: ConsumptionMode;
  unit_rate?: number | null;
  amount: number;
  due_date?: string | null;
  is_pending_meter?: boolean;
  billing_mode?: ItemBillingMode;
  coverage_period?: string | null;
  amount_paid?: number;
  is_paid?: boolean;
  paid_at?: string | null;
};

export type InvoiceItemUpdate = Partial<Omit<InvoiceItemInsert, "id">>;

export type PaymentInsert = {
  id?: string;
  invoice_id: string;
  rentee_id: string;
  amount: number;
  payment_method: string;
  reference_no?: string | null;
  paid_at?: string;
};

export type PaymentUpdate = Partial<Omit<PaymentInsert, "id">>;

export type PaymentAllocationInsert = {
  id?: string;
  payment_id: string;
  invoice_item_id: string;
  amount: number;
};

export type PaymentAllocationUpdate = Partial<
  Omit<PaymentAllocationInsert, "id">
>;

export type UtilityRateInsert = {
  id?: string;
  billing_month: string;
  rate_per_kwh: number;
  effective_label?: string | null;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type UtilityRateUpdate = Partial<Omit<UtilityRateInsert, "id">>;

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: TableRow<Profile>;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: [];
      };
      units: {
        Row: TableRow<Unit>;
        Insert: UnitInsert;
        Update: UnitUpdate;
        Relationships: [
          {
            foreignKeyName: "units_rentee_id_fkey";
            columns: ["rentee_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      unit_recurring_charges: {
        Row: TableRow<UnitRecurringCharge>;
        Insert: UnitRecurringChargeInsert;
        Update: UnitRecurringChargeUpdate;
        Relationships: [
          {
            foreignKeyName: "unit_recurring_charges_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "units";
            referencedColumns: ["id"];
          },
        ];
      };
      invoices: {
        Row: TableRow<Invoice>;
        Insert: InvoiceInsert;
        Update: InvoiceUpdate;
        Relationships: [
          {
            foreignKeyName: "invoices_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "units";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoices_rentee_id_fkey";
            columns: ["rentee_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      invoice_items: {
        Row: TableRow<InvoiceItem>;
        Insert: InvoiceItemInsert;
        Update: InvoiceItemUpdate;
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: TableRow<Payment>;
        Insert: PaymentInsert;
        Update: PaymentUpdate;
        Relationships: [
          {
            foreignKeyName: "payments_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_rentee_id_fkey";
            columns: ["rentee_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      utility_rates: {
        Row: TableRow<UtilityRate>;
        Insert: UtilityRateInsert;
        Update: UtilityRateUpdate;
        Relationships: [
          {
            foreignKeyName: "utility_rates_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_allocations: {
        Row: TableRow<PaymentAllocation>;
        Insert: PaymentAllocationInsert;
        Update: PaymentAllocationUpdate;
        Relationships: [
          {
            foreignKeyName: "payment_allocations_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_allocations_invoice_item_id_fkey";
            columns: ["invoice_item_id"];
            isOneToOne: false;
            referencedRelation: "invoice_items";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
