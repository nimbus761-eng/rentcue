"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  History,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useLoadingOverlay } from "@/components/ui/LoadingOverlayProvider";
import { upsertMonthlyPowerRateAction } from "@/app/actions/rates";
import {
  generateDynamicInvoiceAction,
  generateSplitInvoicesByDueDateAction,
  type GenerateDynamicInvoiceInput,
} from "@/app/actions/billing";
import {
  buildDateForMonthDay,
  computeDefaultCoveragePeriod,
  DEFAULT_PAYMENT_METHOD,
  formatBillingMonthLabel,
  formatReadableDate,
  getMonthDateBounds,
  PAYMENT_METHODS,
  resolveRateForBillingMonth,
  roundCurrency,
} from "@/lib/billing-utils";
import { formatKwhRate, formatMeterReading, formatPHP } from "@/lib/format";
import type {
  ConsumptionMode,
  ItemBillingMode,
  UtilityRate,
} from "@/types/database";
import type { UnitWithDetails } from "./types";

interface DynamicBillBuilderProps {
  occupiedUnits: UnitWithDetails[];
  monthlyRates: UtilityRate[];
  latestGlobalRate: number | null;
  todayStr: string;
  onViewStatements?: () => void;
}

interface EditableRecurringItem {
  id: string;
  enabled: boolean;
  label: string;
  amount: string;
  dueDate: string;
  billingMode: ItemBillingMode;
  coveragePeriod: string;
}

interface CustomLineItem {
  id: string;
  description: string;
  amount: string;
  dueDate: string;
  billingMode: ItemBillingMode;
  coveragePeriod: string;
}

interface PreviewLineItem {
  key: string;
  label: string;
  dueDate: string;
  billingMode: ItemBillingMode;
  coveragePeriod: string;
  amount: number;
  isPendingMeter?: boolean;
  subDetail?: string;
}

const MODE_LABEL: Record<ItemBillingMode, string> = {
  prepaid: "Prepaid",
  postpaid: "Postpaid",
  one_time: "One-time",
};

const INPUT_CLS =
  "h-9 w-full rounded-md border border-[#CBD5DC] bg-surface px-3 text-xs text-ink transition-colors focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:bg-canvas disabled:text-muted";
const WRAP_CLS =
  "flex h-9 items-center overflow-hidden rounded-md border border-[#CBD5DC] bg-surface transition-colors focus-within:border-accent";

export function DynamicBillBuilder({
  occupiedUnits,
  monthlyRates,
  latestGlobalRate,
  todayStr,
  onViewStatements,
}: DynamicBillBuilderProps) {
  const defaultDates = getMonthDateBounds(todayStr);

  const [recordMode, setRecordMode] = useState<"current" | "historical">(
    "current"
  );
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [billingMonth, setBillingMonth] = useState(
    defaultDates.monthStart.slice(0, 7)
  );
  const [useCustomDates, setUseCustomDates] = useState(false);
  const [billingPeriodStart, setBillingPeriodStart] = useState(
    defaultDates.monthStart
  );
  const [billingPeriodEnd, setBillingPeriodEnd] = useState(
    defaultDates.monthEnd
  );

  const derivedMonthBounds = getMonthDateBounds(`${billingMonth}-01`);
  const defaultDueDate = derivedMonthBounds.nextMonthDue;

  // Historical Settlement
  const [isAlreadyPaid, setIsAlreadyPaid] = useState(false);
  const [historicalPaidAt, setHistoricalPaidAt] = useState(
    defaultDates.nextMonthDue
  );
  const [historicalPaymentMethod, setHistoricalPaymentMethod] =
    useState<string>(DEFAULT_PAYMENT_METHOD);
  const [historicalRefNo, setHistoricalRefNo] = useState("");

  // Base Rent
  const [includeBaseRent, setIncludeBaseRent] = useState(true);
  const [baseRentLabel, setBaseRentLabel] = useState("Base Monthly Rent");
  const [baseRentAmount, setBaseRentAmount] = useState("0");
  const [baseRentDueDate, setBaseRentDueDate] = useState(
    defaultDates.nextMonthDue
  );
  const [baseRentMode, setBaseRentMode] = useState<ItemBillingMode>("prepaid");
  const [baseRentCoverage, setBaseRentCoverage] = useState(
    computeDefaultCoveragePeriod(defaultDates.monthStart, "prepaid")
  );

  // Recurring Charges
  const [recurringItems, setRecurringItems] = useState<EditableRecurringItem[]>(
    []
  );

  // Electricity
  const [includeElectricity, setIncludeElectricity] = useState(true);
  const [isPendingMeter, setIsPendingMeter] = useState(false);
  const [consumptionMode, setConsumptionMode] =
    useState<ConsumptionMode>("meter_readings");
  const [prevReading, setPrevReading] = useState("0");
  const [currReading, setCurrReading] = useState("");
  const [prevReadingDate, setPrevReadingDate] = useState("");
  const [currReadingDate, setCurrReadingDate] = useState(todayStr);
  const [directKwh, setDirectKwh] = useState("");
  const [kwhRate, setKwhRate] = useState(
    latestGlobalRate !== null ? String(latestGlobalRate) : ""
  );
  const [savingMonthRate, setSavingMonthRate] = useState(false);
  const [rateSavedNotice, setRateSavedNotice] = useState<string | null>(null);
  const [electricityDueDate, setElectricityDueDate] = useState(
    defaultDates.nextMonthDue
  );
  const [electricityMode, setElectricityMode] =
    useState<ItemBillingMode>("postpaid");
  const [electricityCoverage, setElectricityCoverage] = useState(
    computeDefaultCoveragePeriod(defaultDates.monthStart, "postpaid")
  );

  // Custom Line Items & Notes
  const [customItems, setCustomItems] = useState<CustomLineItem[]>([]);
  const [notes, setNotes] = useState("");
  const [statementSplitMode, setStatementSplitMode] = useState<
    "combined" | "split"
  >("combined");

  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { showLoading, hideLoading } = useLoadingOverlay();

  const selectedUnit =
    occupiedUnits.find((u) => u.id === selectedUnitId) ?? null;

  const billingMonthKey = useCustomDates
    ? billingPeriodStart.slice(0, 7)
    : billingMonth;
  const resolvedMonthlyRate = resolveRateForBillingMonth(
    billingMonthKey,
    monthlyRates
  );
  const expectedUnitRate =
    selectedUnit?.default_kwh_rate ?? resolvedMonthlyRate.rate;
  const hasExplicitMonthRate =
    selectedUnit?.default_kwh_rate !== null || resolvedMonthlyRate.rate !== null;
  const electricityRateInvalid =
    includeElectricity &&
    !isPendingMeter &&
    (!kwhRate.trim() ||
      !Number.isFinite(Number(kwhRate)) ||
      Number(kwhRate) <= 0);

  async function handleSaveMonthRateInline() {
    const parsedRate = Number(kwhRate);
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      setError("Enter a valid power rate greater than ₱0.00/kWh before saving.");
      return;
    }
    setError(null);
    setRateSavedNotice(null);
    setSavingMonthRate(true);
    showLoading("Saving power rate…", `Saving ${billingMonthKey} electricity rate`);
    try {
      const res = await upsertMonthlyPowerRateAction({
        billingMonth: billingMonthKey,
        ratePerKwh: parsedRate,
        applyToAllUnits: false,
      });
      if (!res.ok) {
        setError(res.error);
      } else {
        setRateSavedNotice(
          `Saved ${formatKwhRate(parsedRate)} for ${formatBillingMonthLabel(billingMonthKey)}.`
        );
      }
    } finally {
      setSavingMonthRate(false);
      hideLoading();
    }
  }

  function handleSelectUnit(unitId: string) {
    setSelectedUnitId(unitId);
    setError(null);
    setSuccessMessage(null);

    const unit = occupiedUnits.find((u) => u.id === unitId);
    if (!unit) {
      setRecurringItems([]);
      setCustomItems([]);
      return;
    }

    const defaultRentDue = unit.rent_due_day
      ? buildDateForMonthDay(defaultDueDate, unit.rent_due_day)
      : defaultDueDate;
    const rentMode: ItemBillingMode = unit.rent_billing_mode ?? "prepaid";

    setIncludeBaseRent(true);
    setBaseRentLabel(`Base Monthly Rent — ${unit.unit_code}`);
    setBaseRentAmount(String(unit.base_monthly_rent));
    setBaseRentDueDate(defaultRentDue);
    setBaseRentMode(rentMode);
    setBaseRentCoverage(
      computeDefaultCoveragePeriod(billingPeriodStart, rentMode)
    );

    const activeCharges = (unit.unit_recurring_charges ?? []).filter(
      (c) => c.is_active
    );
    setRecurringItems(
      activeCharges.map((charge) => {
        const mode: ItemBillingMode = charge.billing_mode ?? "postpaid";
        return {
          id: charge.id,
          enabled: true,
          label: charge.label,
          amount: String(charge.amount),
          dueDate: charge.due_day
            ? buildDateForMonthDay(defaultDueDate, charge.due_day)
            : defaultDueDate,
          billingMode: mode,
          coveragePeriod: computeDefaultCoveragePeriod(
            billingPeriodStart,
            mode
          ),
        };
      })
    );

    setIncludeElectricity(true);
    setIsPendingMeter(false);
    setPrevReading(String(unit.last_electric_reading));
    setCurrReading("");
    setPrevReadingDate(unit.last_electric_reading_date ?? "");
    setCurrReadingDate(todayStr);
    setDirectKwh("");
    const monthRate = resolveRateForBillingMonth(
      billingMonthKey,
      monthlyRates
    );
    const nextRateVal = unit.default_kwh_rate ?? monthRate.rate;
    setKwhRate(nextRateVal !== null ? String(nextRateVal) : "");
    setRateSavedNotice(null);
    setElectricityDueDate(defaultDueDate);
    setElectricityMode("postpaid");
    setElectricityCoverage(
      computeDefaultCoveragePeriod(billingPeriodStart, "postpaid")
    );
    setCustomItems([]);
    setNotes("");
  }

  function handleBillingMonthChange(nextMonth: string) {
    if (!/^\d{4}-\d{2}$/.test(nextMonth)) return;
    const bounds = getMonthDateBounds(`${nextMonth}-01`);

    setBillingMonth(nextMonth);
    setBillingPeriodStart(bounds.monthStart);
    setBillingPeriodEnd(bounds.monthEnd);

    const nextRentDue = selectedUnit?.rent_due_day
      ? buildDateForMonthDay(bounds.nextMonthDue, selectedUnit.rent_due_day)
      : bounds.nextMonthDue;

    setBaseRentDueDate(nextRentDue);
    setBaseRentCoverage(
      computeDefaultCoveragePeriod(bounds.monthStart, baseRentMode)
    );
    setElectricityDueDate(bounds.nextMonthDue);
    setElectricityCoverage(
      computeDefaultCoveragePeriod(bounds.monthStart, electricityMode)
    );

    const unitChargeDueDays = new Map(
      (selectedUnit?.unit_recurring_charges ?? []).map((c) => [c.id, c.due_day])
    );
    setRecurringItems((prev) =>
      prev.map((item) => {
        const dueDay = unitChargeDueDays.get(item.id);
        return {
          ...item,
          dueDate: dueDay
            ? buildDateForMonthDay(bounds.nextMonthDue, dueDay)
            : bounds.nextMonthDue,
          coveragePeriod: computeDefaultCoveragePeriod(
            bounds.monthStart,
            item.billingMode
          ),
        };
      })
    );

    setCustomItems((prev) =>
      prev.map((item) => ({
        ...item,
        dueDate: bounds.nextMonthDue,
        coveragePeriod: computeDefaultCoveragePeriod(
          bounds.monthStart,
          item.billingMode
        ),
      }))
    );

    if (recordMode === "historical") {
      setHistoricalPaidAt(bounds.nextMonthDue);
    }

    if (selectedUnit && selectedUnit.default_kwh_rate === null) {
      const nextMatched = resolveRateForBillingMonth(nextMonth, monthlyRates);
      setKwhRate(nextMatched.rate !== null ? String(nextMatched.rate) : "");
      setRateSavedNotice(null);
    }
  }

  function handlePeriodStartChange(nextStart: string) {
    setBillingPeriodStart(nextStart);
    const nextMonth = nextStart.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(nextMonth)) {
      setBillingMonth(nextMonth);
    }
    setBaseRentCoverage(computeDefaultCoveragePeriod(nextStart, baseRentMode));
    setElectricityCoverage(
      computeDefaultCoveragePeriod(nextStart, electricityMode)
    );
    setRecurringItems((prev) =>
      prev.map((item) => ({
        ...item,
        coveragePeriod: computeDefaultCoveragePeriod(
          nextStart,
          item.billingMode
        ),
      }))
    );

    if (selectedUnit && selectedUnit.default_kwh_rate === null) {
      const nextMatched = resolveRateForBillingMonth(nextMonth, monthlyRates);
      setKwhRate(nextMatched.rate !== null ? String(nextMatched.rate) : "");
      setRateSavedNotice(null);
    }
  }

  function handleToggleCustomDates() {
    if (useCustomDates) {
      const bounds = getMonthDateBounds(`${billingMonth}-01`);
      setUseCustomDates(false);
      setBillingPeriodStart(bounds.monthStart);
      setBillingPeriodEnd(bounds.monthEnd);
      setBaseRentCoverage(
        computeDefaultCoveragePeriod(bounds.monthStart, baseRentMode)
      );
      setElectricityCoverage(
        computeDefaultCoveragePeriod(bounds.monthStart, electricityMode)
      );
      setRecurringItems((prev) =>
        prev.map((item) => ({
          ...item,
          coveragePeriod: computeDefaultCoveragePeriod(
            bounds.monthStart,
            item.billingMode
          ),
        }))
      );
    } else {
      setUseCustomDates(true);
    }
  }

  function addCustomLine() {
    setCustomItems((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}-${prev.length}`,
        description: "",
        amount: "",
        dueDate: defaultDueDate,
        billingMode: "one_time",
        coveragePeriod: computeDefaultCoveragePeriod(
          billingPeriodStart,
          "one_time"
        ),
      },
    ]);
  }

  // Live Calculations
  const parsedBaseRent = includeBaseRent
    ? Number.isFinite(Number(baseRentAmount))
      ? roundCurrency(Number(baseRentAmount))
      : 0
    : 0;

  const recurringSubtotal = roundCurrency(
    recurringItems
      .filter((item) => item.enabled)
      .reduce((sum, item) => {
        const val = Number(item.amount);
        return sum + (Number.isFinite(val) ? roundCurrency(val) : 0);
      }, 0)
  );

  const prevNum = Number(prevReading);
  const currNum = currReading === "" ? null : Number(currReading);
  const directKwhNum = directKwh === "" ? null : Number(directKwh);
  const rateNum = Number(kwhRate);
  const isDirectKwhMode = consumptionMode === "direct_kwh";

  const electricityReadingInvalid =
    includeElectricity &&
    !isPendingMeter &&
    (isDirectKwhMode
      ? directKwhNum !== null &&
        (!Number.isFinite(directKwhNum) || directKwhNum < 0)
      : currNum !== null &&
        Number.isFinite(prevNum) &&
        Number.isFinite(currNum) &&
        currNum < prevNum);

  const hasElectricityUsageInput = isDirectKwhMode
    ? directKwhNum !== null
    : currNum !== null;

  const consumedKwh =
    includeElectricity && !isPendingMeter && !electricityReadingInvalid
      ? isDirectKwhMode
        ? directKwhNum !== null && Number.isFinite(directKwhNum)
          ? roundCurrency(directKwhNum)
          : 0
        : currNum !== null &&
            Number.isFinite(prevNum) &&
            Number.isFinite(currNum) &&
            currNum >= prevNum
          ? roundCurrency(currNum - prevNum)
          : 0
      : 0;

  const electricitySubtotal =
    includeElectricity &&
    !isPendingMeter &&
    hasElectricityUsageInput &&
    Number.isFinite(rateNum) &&
    rateNum >= 0 &&
    !electricityReadingInvalid
      ? roundCurrency(consumedKwh * rateNum)
      : 0;

  const customSubtotal = roundCurrency(
    customItems.reduce((sum, item) => {
      const val = Number(item.amount);
      return sum + (Number.isFinite(val) ? roundCurrency(val) : 0);
    }, 0)
  );

  const grandTotal = roundCurrency(
    parsedBaseRent + recurringSubtotal + electricitySubtotal + customSubtotal
  );

  const previewItems: PreviewLineItem[] = [];
  if (selectedUnit) {
    if (includeBaseRent) {
      previewItems.push({
        key: "base-rent",
        label: baseRentLabel.trim() || "Base Monthly Rent",
        dueDate: baseRentDueDate || defaultDueDate,
        billingMode: baseRentMode,
        coveragePeriod: baseRentCoverage,
        amount: parsedBaseRent,
      });
    }

    if (includeElectricity) {
      const prevDateSuffix = prevReadingDate
        ? ` (${formatReadableDate(prevReadingDate)})`
        : "";
      const currDateSuffix = currReadingDate
        ? ` (${formatReadableDate(currReadingDate)})`
        : "";
      const elecSub = isPendingMeter
        ? "Meter reading pending"
        : hasElectricityUsageInput && !electricityReadingInvalid
          ? isDirectKwhMode
            ? `${formatMeterReading(consumedKwh)} @ ${formatKwhRate(rateNum)}`
            : `${formatMeterReading(prevNum)}${prevDateSuffix} → ${formatMeterReading(currNum ?? 0)}${currDateSuffix}`
          : undefined;

      previewItems.push({
        key: "electricity",
        label: isPendingMeter ? "Electricity (Pending)" : "Electricity",
        dueDate: electricityDueDate || defaultDueDate,
        billingMode: electricityMode,
        coveragePeriod: electricityCoverage,
        amount: electricitySubtotal,
        isPendingMeter,
        subDetail: elecSub,
      });
    }

    for (const charge of recurringItems) {
      if (!charge.enabled) continue;
      const amt = Number(charge.amount);
      previewItems.push({
        key: `rec-${charge.id}`,
        label: charge.label.trim() || "Recurring Fee",
        dueDate: charge.dueDate || defaultDueDate,
        billingMode: charge.billingMode,
        coveragePeriod: charge.coveragePeriod,
        amount: Number.isFinite(amt) ? roundCurrency(amt) : 0,
      });
    }

    for (const custom of customItems) {
      if (!custom.description.trim() && custom.amount.trim() === "") continue;
      const amt = Number(custom.amount);
      previewItems.push({
        key: `cust-${custom.id}`,
        label: custom.description.trim() || "Adjustment",
        dueDate: custom.dueDate || defaultDueDate,
        billingMode: custom.billingMode,
        coveragePeriod: custom.coveragePeriod,
        amount: Number.isFinite(amt) ? roundCurrency(amt) : 0,
      });
    }
  }

  const groupedPreview = previewItems.reduce<
    Map<string, { items: PreviewLineItem[]; subtotal: number }>
  >((acc, item) => {
    const key = item.dueDate || defaultDueDate;
    const entry = acc.get(key) ?? { items: [], subtotal: 0 };
    entry.items.push(item);
    if (!item.isPendingMeter) {
      entry.subtotal = roundCurrency(entry.subtotal + item.amount);
    }
    acc.set(key, entry);
    return acc;
  }, new Map());

  const sortedPreviewGroups = [...groupedPreview.entries()].sort(([a], [b]) =>
    a.localeCompare(b)
  );

  function handlePublish(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!selectedUnit || !selectedUnit.rentee_id) {
      setError("Select an occupied unit first.");
      return;
    }

    const items: GenerateDynamicInvoiceInput["items"] = [];

    if (includeBaseRent) {
      const amt = Number(baseRentAmount);
      if (!Number.isFinite(amt) || amt < 0) {
        setError("Base monthly rent must be a valid non-negative amount.");
        return;
      }
      items.push({
        item_type: "base_rent",
        description: baseRentLabel.trim() || "Base Monthly Rent",
        amount: roundCurrency(amt),
        due_date: baseRentDueDate || defaultDueDate,
        is_pending_meter: false,
        billing_mode: baseRentMode,
        coverage_period: baseRentCoverage.trim() || null,
      });
    }

    for (const charge of recurringItems) {
      if (!charge.enabled) continue;
      const amt = Number(charge.amount);
      if (!charge.label.trim()) {
        setError("Every enabled recurring charge must have a label.");
        return;
      }
      if (!Number.isFinite(amt) || amt < 0) {
        setError(`"${charge.label}" must have a valid non-negative amount.`);
        return;
      }
      items.push({
        item_type: "recurring",
        description: charge.label.trim(),
        amount: roundCurrency(amt),
        due_date: charge.dueDate || defaultDueDate,
        is_pending_meter: false,
        billing_mode: charge.billingMode,
        coverage_period: charge.coveragePeriod.trim() || null,
      });
    }

    if (includeElectricity) {
      if (isPendingMeter) {
        const prevVal = Number(prevReading);
        items.push({
          item_type: "electricity",
          description: "Electricity (Pending Meter Reading)",
          prev_reading:
            !isDirectKwhMode && Number.isFinite(prevVal)
              ? roundCurrency(prevVal)
              : null,
          curr_reading: null,
          prev_reading_date: null,
          curr_reading_date: null,
          consumption: null,
          consumption_mode: consumptionMode,
          unit_rate: null,
          amount: 0,
          due_date: electricityDueDate || defaultDueDate,
          is_pending_meter: true,
          billing_mode: electricityMode,
          coverage_period: electricityCoverage.trim() || null,
        });
      } else if (isDirectKwhMode) {
        if (directKwh.trim() === "") {
          setError("Enter total kWh consumed, or mark electricity as pending.");
          return;
        }
        const kwhVal = Number(directKwh);
        const rateVal = Number(kwhRate);
        if (!Number.isFinite(kwhVal) || kwhVal < 0) {
          setError("kWh consumed must be 0 or greater.");
          return;
        }
        if (!Number.isFinite(rateVal) || rateVal < 0) {
          setError("Rate per kWh cannot be negative.");
          return;
        }
        const kwhUsed = roundCurrency(kwhVal);
        const formattedKwh = kwhUsed.toLocaleString("en-PH", {
          maximumFractionDigits: 2,
        });
        const formattedRate = rateVal.toLocaleString("en-PH", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 4,
        });
        items.push({
          item_type: "electricity",
          description: `Electricity Usage (${formattedKwh} kWh @ ₱${formattedRate}/kWh)`,
          prev_reading: null,
          curr_reading: null,
          prev_reading_date: null,
          curr_reading_date: null,
          consumption: kwhUsed,
          consumption_mode: "direct_kwh",
          unit_rate: rateVal,
          amount: roundCurrency(kwhUsed * rateVal),
          due_date: electricityDueDate || defaultDueDate,
          is_pending_meter: false,
          billing_mode: electricityMode,
          coverage_period: electricityCoverage.trim() || null,
        });
      } else {
        if (currReading.trim() === "") {
          setError("Enter the current meter count, or mark electricity as pending.");
          return;
        }
        const prevVal = Number(prevReading);
        const currVal = Number(currReading);
        const rateVal = Number(kwhRate);
        if (
          !Number.isFinite(prevVal) ||
          !Number.isFinite(currVal) ||
          !Number.isFinite(rateVal)
        ) {
          setError("Enter valid numeric values for electricity meter.");
          return;
        }
        if (currVal < prevVal) {
          setError("Current meter count cannot be lower than previous count.");
          return;
        }
        if (rateVal < 0) {
          setError("Rate per kWh cannot be negative.");
          return;
        }
        const kwhUsed = roundCurrency(currVal - prevVal);
        items.push({
          item_type: "electricity",
          description: `Electricity (${kwhUsed.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kWh @ ₱${rateVal}/kWh)`,
          prev_reading: roundCurrency(prevVal),
          curr_reading: roundCurrency(currVal),
          prev_reading_date: prevReadingDate || null,
          curr_reading_date: currReadingDate || null,
          consumption: kwhUsed,
          consumption_mode: "meter_readings",
          unit_rate: rateVal,
          amount: roundCurrency(kwhUsed * rateVal),
          due_date: electricityDueDate || defaultDueDate,
          is_pending_meter: false,
          billing_mode: electricityMode,
          coverage_period: electricityCoverage.trim() || null,
        });
      }
    }

    for (const custom of customItems) {
      const desc = custom.description.trim();
      const amt = Number(custom.amount);
      if (!desc && custom.amount.trim() === "") continue;
      if (!desc) {
        setError("Every custom line item needs a description.");
        return;
      }
      if (!Number.isFinite(amt)) {
        setError(`"${desc}" needs a valid peso amount.`);
        return;
      }
      items.push({
        item_type: "custom",
        description: desc,
        amount: roundCurrency(amt),
        due_date: custom.dueDate || defaultDueDate,
        is_pending_meter: false,
        billing_mode: custom.billingMode,
        coverage_period: custom.coveragePeriod.trim() || null,
      });
    }

    if (items.length === 0) {
      setError("Include at least one charge before publishing.");
      return;
    }

    if (grandTotal < 0) {
      setError("Statement total cannot be negative.");
      return;
    }

    const itemDueDates = items
      .map((i) => i.due_date)
      .filter((d): d is string => Boolean(d))
      .sort();
    const effectiveParentDueDate = itemDueDates[0] ?? defaultDueDate;

    const effectiveBounds = useCustomDates
      ? { monthStart: billingPeriodStart, monthEnd: billingPeriodEnd }
      : getMonthDateBounds(`${billingMonth}-01`);

    const payload: GenerateDynamicInvoiceInput = {
      unitId: selectedUnit.id,
      renteeId: selectedUnit.rentee_id,
      billingPeriodStart: effectiveBounds.monthStart,
      billingPeriodEnd: effectiveBounds.monthEnd,
      dueDate: effectiveParentDueDate,
      notes: notes.trim() || null,
      items,
      isHistorical: recordMode === "historical",
      historicalPayment:
        recordMode === "historical" && isAlreadyPaid
          ? {
              isAlreadyPaid: true,
              paidAt: historicalPaidAt || effectiveParentDueDate,
              paymentMethod: historicalPaymentMethod || DEFAULT_PAYMENT_METHOD,
              referenceNo: historicalRefNo.trim() || null,
            }
          : undefined,
    };

    const shouldSplitByDueDate =
      statementSplitMode === "split" && sortedPreviewGroups.length >= 2;

    startTransition(async () => {
      showLoading(
        shouldSplitByDueDate
          ? "Generating statements…"
          : "Generating statement…",
        "Saving line items and updating meter ledger"
      );
      try {
        const result = shouldSplitByDueDate
          ? await generateSplitInvoicesByDueDateAction(payload)
          : await generateDynamicInvoiceAction(payload);
        if (!result.ok) {
          setError(result.error);
          return;
        }

        setSuccessMessage(result.message ?? "Statement published.");
        setSelectedUnitId("");
        setRecurringItems([]);
        setCustomItems([]);
        setCurrReading("");
        setPrevReadingDate("");
        setCurrReadingDate(todayStr);
        setDirectKwh("");
        setIsPendingMeter(false);
        setIsAlreadyPaid(false);
        setHistoricalPaymentMethod(DEFAULT_PAYMENT_METHOD);
        setHistoricalRefNo("");
        setNotes("");
        setStatementSplitMode("combined");
      } finally {
        hideLoading();
      }
    });
  }

  if (occupiedUnits.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface px-6 py-10 text-center">
        <p className="text-sm font-medium text-ink">No occupied units yet</p>
        <p className="mt-1 text-xs text-muted">
          Assign a rentee to a unit before creating a statement.
        </p>
        <Link
          href="/owner/rentees"
          className="mt-4 inline-flex h-9 items-center rounded-md bg-accent px-4 text-xs font-medium text-white hover:bg-accent-hover"
        >
          Go to Units &amp; Rentees
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-status-overdue-text/25 bg-status-overdue-bg px-4 py-3 text-xs text-status-overdue-text"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {successMessage ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-status-paid-text/25 bg-status-paid-bg px-4 py-3 text-xs text-status-paid-text"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {successMessage}
          </span>
          {onViewStatements ? (
            <button
              type="button"
              onClick={onViewStatements}
              className="font-semibold underline underline-offset-4"
            >
              View Statements →
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[1fr_400px]">
        {/* LEFT: Single Continuous White Form Sheet */}
        <form
          id="dynamic-bill-builder-form"
          onSubmit={handlePublish}
          className={`glass-card min-w-0 divide-y divide-border rounded-2xl transition-colors ${
            recordMode === "historical"
              ? "border-t-2 border-t-[#F07C24]"
              : ""
          }`}
        >
          {/* 1. Unit, Record Mode & Dates */}
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-ink">
                  Unit &amp; billing period
                </h2>
                {recordMode === "historical" ? (
                  <span className="rounded border border-[#F07C24]/25 bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-medium text-[#B45309]">
                    Historical
                  </span>
                ) : null}
              </div>

              <div className="inline-flex items-center gap-0.5 rounded-md border border-[#DDE5E8] bg-[#F4F7F8] p-0.5 text-xs">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    setRecordMode("current");
                    setIsAlreadyPaid(false);
                  }}
                  className={`rounded px-2.5 py-1 font-medium transition-colors ${
                    recordMode === "current"
                      ? "bg-[#FFFFFF] text-[#1E2B3A] shadow-2xs"
                      : "text-[#4B5D6B] hover:text-[#1E2B3A]"
                  }`}
                >
                  New statement
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    setRecordMode("historical");
                    setHistoricalPaidAt(
                      baseRentDueDate || electricityDueDate || defaultDueDate
                    );
                  }}
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition-colors ${
                    recordMode === "historical"
                      ? "border border-[#F07C24]/30 bg-[#FFFBEB] text-[#B45309]"
                      : "border border-transparent text-[#4B5D6B] hover:text-[#1E2B3A]"
                  }`}
                >
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  Past record
                </button>
              </div>
            </div>

            {recordMode === "historical" ? (
              <div
                role="note"
                className="rounded-lg border border-[#F07C24]/25 bg-[#FFFBEB] px-3.5 py-2.5 text-xs leading-relaxed text-[#92400E]"
              >
                <strong className="font-semibold">
                  Backfill mode — Past record:
                </strong>{" "}
                This statement is saved for history only. It will not overwrite
                the unit&apos;s current meter baseline or send a new-bill
                notification to the tenant.
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-12">
              <div className="space-y-1 sm:col-span-7">
                <label
                  htmlFor="bill-unit-select"
                  className="block text-xs font-medium text-muted"
                >
                  Unit
                </label>
                <select
                  id="bill-unit-select"
                  value={selectedUnitId}
                  disabled={isPending}
                  onChange={(e) => handleSelectUnit(e.target.value)}
                  className={INPUT_CLS}
                >
                  <option value="">Select unit...</option>
                  {occupiedUnits.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.unit_code} — {unit.rentee?.full_name ?? "Assigned"}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1 sm:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="bill-month"
                    className="block text-xs font-medium text-muted"
                  >
                    Billing month
                  </label>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleToggleCustomDates}
                    className="text-[11px] font-medium text-[#158A82] hover:text-[#0F6D67] hover:underline disabled:opacity-60"
                  >
                    {useCustomDates ? "Use full month" : "Custom dates"}
                  </button>
                </div>
                <input
                  id="bill-month"
                  type="month"
                  required
                  disabled={isPending}
                  value={billingMonth}
                  onChange={(e) => handleBillingMonthChange(e.target.value)}
                  className={`${INPUT_CLS} px-2.5 font-mono tabular-nums`}
                />
              </div>
            </div>

            {useCustomDates ? (
              <div className="grid gap-3 rounded-lg border border-[#DDE5E8] bg-[#F4F7F8]/60 p-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="bill-period-start"
                    className="block text-xs font-medium text-muted"
                  >
                    Start
                  </label>
                  <input
                    id="bill-period-start"
                    type="date"
                    required
                    disabled={isPending}
                    value={billingPeriodStart}
                    onChange={(e) => handlePeriodStartChange(e.target.value)}
                    className={`${INPUT_CLS} px-2 font-mono tabular-nums`}
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="bill-period-end"
                    className="block text-xs font-medium text-muted"
                  >
                    End
                  </label>
                  <input
                    id="bill-period-end"
                    type="date"
                    required
                    disabled={isPending}
                    value={billingPeriodEnd}
                    onChange={(e) => setBillingPeriodEnd(e.target.value)}
                    className={`${INPUT_CLS} px-2 font-mono tabular-nums`}
                  />
                </div>
              </div>
            ) : null}
          </div>

          {selectedUnit ? (
            <>
              {/* 2. Base Rent */}
              <div className="space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
                    <input
                      type="checkbox"
                      checked={includeBaseRent}
                      disabled={isPending}
                      onChange={(e) => setIncludeBaseRent(e.target.checked)}
                      className="h-4 w-4 rounded border-border accent-accent"
                    />
                    Base rent
                  </label>
                  <span className="font-mono text-xs text-muted tabular-nums">
                    Default {formatPHP(selectedUnit.base_monthly_rent)}
                  </span>
                </div>

                {includeBaseRent ? (
                  <div className="grid gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-5">
                      <input
                        type="text"
                        value={baseRentLabel}
                        disabled={isPending}
                        onChange={(e) => setBaseRentLabel(e.target.value)}
                        aria-label="Base rent description"
                        className={INPUT_CLS}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <select
                        aria-label="Base rent billing mode"
                        disabled={isPending}
                        value={baseRentMode}
                        onChange={(e) => {
                          const mode = e.target.value as ItemBillingMode;
                          setBaseRentMode(mode);
                          setBaseRentCoverage(
                            computeDefaultCoveragePeriod(
                              billingPeriodStart,
                              mode
                            )
                          );
                        }}
                        className={`${INPUT_CLS} px-2`}
                      >
                        <option value="prepaid">Prepaid</option>
                        <option value="postpaid">Postpaid</option>
                        <option value="one_time">One-time</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <input
                        type="text"
                        disabled={isPending}
                        value={baseRentCoverage}
                        onChange={(e) => setBaseRentCoverage(e.target.value)}
                        placeholder="Period"
                        aria-label="Base rent coverage"
                        className={`${INPUT_CLS} px-2 font-mono`}
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <div className={WRAP_CLS}>
                        <span className="border-r border-border bg-canvas px-2.5 font-mono text-xs text-muted">
                          ₱
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          disabled={isPending}
                          value={baseRentAmount}
                          onChange={(e) => setBaseRentAmount(e.target.value)}
                          aria-label="Base rent amount"
                          className="h-full w-full bg-transparent px-2.5 text-right font-mono text-xs font-semibold text-ink tabular-nums focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 sm:col-span-12">
                      <span className="text-xs text-muted">Due date:</span>
                      <input
                        type="date"
                        aria-label="Base rent due date"
                        disabled={isPending}
                        value={baseRentDueDate}
                        onChange={(e) => setBaseRentDueDate(e.target.value)}
                        className="h-7 rounded border border-border bg-surface px-2 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              {/* 3. Electricity */}
              <div className="space-y-3.5 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
                    <input
                      type="checkbox"
                      checked={includeElectricity}
                      disabled={isPending}
                      onChange={(e) => setIncludeElectricity(e.target.checked)}
                      className="h-4 w-4 rounded border-border accent-accent"
                    />
                    Electricity
                  </label>

                  {includeElectricity ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="inline-flex rounded-md border border-border bg-canvas p-0.5 text-xs">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => setConsumptionMode("meter_readings")}
                          className={`rounded px-2.5 py-1 font-medium ${
                            !isDirectKwhMode
                              ? "bg-surface text-ink shadow-2xs"
                              : "text-muted hover:text-ink"
                          }`}
                        >
                          Meter readings
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => setConsumptionMode("direct_kwh")}
                          className={`rounded px-2.5 py-1 font-medium ${
                            isDirectKwhMode
                              ? "bg-surface text-ink shadow-2xs"
                              : "text-muted hover:text-ink"
                          }`}
                        >
                          Direct kWh
                        </button>
                      </div>

                      <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted">
                        <input
                          type="checkbox"
                          checked={isPendingMeter}
                          disabled={isPending}
                          onChange={(e) => setIsPendingMeter(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-border accent-accent"
                        />
                        Leave pending
                      </label>
                    </div>
                  ) : null}
                </div>

                {includeElectricity ? (
                  <div className="space-y-3">
                    {isDirectKwhMode ? (
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1">
                          <label
                            htmlFor="elec-direct-kwh"
                            className="block text-xs font-medium text-muted"
                          >
                            kWh consumed
                          </label>
                          <div className={WRAP_CLS}>
                            <input
                              id="elec-direct-kwh"
                              type="number"
                              min="0"
                              step="0.01"
                              required={!isPendingMeter}
                              disabled={isPending || isPendingMeter}
                              value={isPendingMeter ? "" : directKwh}
                              onChange={(e) => setDirectKwh(e.target.value)}
                              placeholder={
                                isPendingMeter ? "Pending" : "0.00"
                              }
                              className="h-full w-full bg-transparent px-2.5 font-mono text-xs text-ink tabular-nums focus:outline-none"
                            />
                            <span className="border-l border-border bg-canvas px-2 font-mono text-[11px] text-muted">
                              kWh
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <label
                              htmlFor="elec-rate"
                              className="block text-xs font-medium text-muted"
                            >
                              Rate ({formatBillingMonthLabel(billingMonthKey)})
                            </label>
                            {!isPendingMeter &&
                            Number(kwhRate) !== expectedUnitRate ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setKwhRate(String(expectedUnitRate))
                                }
                                className="text-[11px] text-accent hover:underline"
                              >
                                Reset
                              </button>
                            ) : null}
                          </div>
                          <div className={WRAP_CLS}>
                            <span className="border-r border-border bg-canvas px-2 font-mono text-xs text-muted">
                              ₱
                            </span>
                            <input
                              id="elec-rate"
                              type="number"
                              min="0"
                              step="0.0001"
                              required={!isPendingMeter}
                              disabled={isPending || isPendingMeter}
                              value={isPendingMeter ? "" : kwhRate}
                              onChange={(e) => setKwhRate(e.target.value)}
                              className="h-full w-full bg-transparent px-2 font-mono text-xs text-ink tabular-nums focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="elec-due-date"
                            className="block text-xs font-medium text-muted"
                          >
                            Due date
                          </label>
                          <input
                            id="elec-due-date"
                            type="date"
                            disabled={isPending}
                            value={electricityDueDate}
                            onChange={(e) =>
                              setElectricityDueDate(e.target.value)
                            }
                            className={`${INPUT_CLS} px-2 font-mono tabular-nums`}
                          />
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <div className="space-y-1">
                            <label
                              htmlFor="elec-prev"
                              className="block text-xs font-medium text-muted"
                            >
                              Previous count
                            </label>
                            <div className={WRAP_CLS}>
                              <input
                                id="elec-prev"
                                type="number"
                                min="0"
                                step="0.01"
                                required
                                disabled={isPending}
                                value={prevReading}
                                onChange={(e) => setPrevReading(e.target.value)}
                                className="h-full w-full bg-transparent px-2.5 font-mono text-xs text-ink tabular-nums focus:outline-none"
                              />
                              <span className="border-l border-border bg-canvas px-2 font-mono text-[11px] text-muted">
                                kWh
                              </span>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="elec-prev-date"
                              className="block text-xs font-medium text-muted"
                            >
                              Prev. date (opt.)
                            </label>
                            <div className={WRAP_CLS}>
                              <input
                                id="elec-prev-date"
                                type="date"
                                disabled={isPending || isPendingMeter}
                                value={isPendingMeter ? "" : prevReadingDate}
                                onChange={(e) =>
                                  setPrevReadingDate(e.target.value)
                                }
                                className="h-full w-full bg-transparent px-2 font-mono text-xs text-ink tabular-nums focus:outline-none"
                              />
                              {prevReadingDate && !isPendingMeter ? (
                                <button
                                  type="button"
                                  onClick={() => setPrevReadingDate("")}
                                  aria-label="Clear previous reading date"
                                  className="border-l border-border px-2 text-muted hover:text-status-overdue-text"
                                >
                                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              ) : null}
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="elec-curr"
                              className="block text-xs font-medium text-muted"
                            >
                              Current count
                            </label>
                            <div
                              className={`${WRAP_CLS} ${
                                electricityReadingInvalid
                                  ? "border-status-overdue-text"
                                  : ""
                              }`}
                            >
                              <input
                                id="elec-curr"
                                type="number"
                                min="0"
                                step="0.01"
                                required={!isPendingMeter}
                                disabled={isPending || isPendingMeter}
                                value={isPendingMeter ? "" : currReading}
                                onChange={(e) => setCurrReading(e.target.value)}
                                placeholder={
                                  isPendingMeter
                                    ? "Pending"
                                    : `>= ${prevReading}`
                                }
                                className="h-full w-full bg-transparent px-2.5 font-mono text-xs text-ink tabular-nums focus:outline-none"
                              />
                              <span className="border-l border-border bg-canvas px-2 font-mono text-[11px] text-muted">
                                kWh
                              </span>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="elec-curr-date"
                              className="block text-xs font-medium text-muted"
                            >
                              Curr. date
                            </label>
                            <input
                              id="elec-curr-date"
                              type="date"
                              disabled={isPending || isPendingMeter}
                              value={isPendingMeter ? "" : currReadingDate}
                              onChange={(e) =>
                                setCurrReadingDate(e.target.value)
                              }
                              className={`${INPUT_CLS} px-2 font-mono tabular-nums`}
                            />
                          </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-3">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <label
                                htmlFor="elec-rate"
                                className="block text-xs font-medium text-muted"
                              >
                                Rate ({formatBillingMonthLabel(billingMonthKey)})
                              </label>
                              {!isPendingMeter &&
                              expectedUnitRate !== null &&
                              Number(kwhRate) !== expectedUnitRate ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setKwhRate(String(expectedUnitRate))
                                  }
                                  className="text-[11px] text-accent hover:underline"
                                >
                                  Reset
                                </button>
                              ) : null}
                            </div>
                            <div
                              className={`${WRAP_CLS} ${
                                electricityRateInvalid
                                  ? "border-status-overdue-text"
                                  : ""
                              }`}
                            >
                              <span className="border-r border-border bg-canvas px-2 font-mono text-xs text-muted">
                                ₱
                              </span>
                              <input
                                id="elec-rate"
                                type="number"
                                min="0.0001"
                                step="0.0001"
                                required={!isPendingMeter}
                                disabled={isPending || isPendingMeter}
                                value={isPendingMeter ? "" : kwhRate}
                                onChange={(e) => {
                                  setKwhRate(e.target.value);
                                  setRateSavedNotice(null);
                                }}
                                placeholder={`Enter ₱/kWh for ${billingMonthKey}`}
                                className="h-full w-full bg-transparent px-2 font-mono text-xs text-ink tabular-nums placeholder:font-sans placeholder:text-muted/65 focus:outline-none"
                              />
                            </div>
                            {!isPendingMeter && !hasExplicitMonthRate ? (
                              <div className="mt-1.5 space-y-1">
                                <span className="inline-flex items-center rounded-md border border-status-pending-text/25 bg-status-pending-bg px-2 py-0.5 text-[10px] font-semibold text-status-pending-text">
                                  No power rate set for {billingMonthKey}
                                </span>
                                {resolvedMonthlyRate.referenceRate !== null &&
                                resolvedMonthlyRate.referenceMonth ? (
                                  <p className="font-mono text-[10px] text-muted tabular-nums">
                                    Previous month (
                                    {resolvedMonthlyRate.referenceMonth}):{" "}
                                    {formatKwhRate(
                                      resolvedMonthlyRate.referenceRate
                                    )}
                                  </p>
                                ) : null}
                                {Number(kwhRate) > 0 ? (
                                  <button
                                    type="button"
                                    disabled={savingMonthRate}
                                    onClick={handleSaveMonthRateInline}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F6D67] underline underline-offset-2 hover:text-[#1B2633] disabled:opacity-60"
                                  >
                                    Save rate for {billingMonthKey}
                                  </button>
                                ) : null}
                              </div>
                            ) : null}
                            {rateSavedNotice ? (
                              <p className="mt-1 text-[10px] font-medium text-[#0F6D67]">
                                {rateSavedNotice}
                              </p>
                            ) : null}
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="elec-coverage"
                              className="block text-xs font-medium text-muted"
                            >
                              Coverage
                            </label>
                            <input
                              id="elec-coverage"
                              type="text"
                              disabled={isPending}
                              value={electricityCoverage}
                              onChange={(e) =>
                                setElectricityCoverage(e.target.value)
                              }
                              className={`${INPUT_CLS} font-mono`}
                            />
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="elec-due-date"
                              className="block text-xs font-medium text-muted"
                            >
                              Due date
                            </label>
                            <input
                              id="elec-due-date"
                              type="date"
                              disabled={isPending}
                              value={electricityDueDate}
                              onChange={(e) =>
                                setElectricityDueDate(e.target.value)
                              }
                              className={`${INPUT_CLS} px-2 font-mono tabular-nums`}
                            />
                          </div>
                        </div>
                      </>
                    )}

                    {/* Clean single-line calculated readout */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-canvas px-3.5 py-2 text-xs">
                      {isPendingMeter ? (
                        <span className="text-status-pending-text">
                          Meter reading will be entered later (₱0.00 for now)
                        </span>
                      ) : electricityReadingInvalid ? (
                        <span className="text-status-overdue-text">
                          {isDirectKwhMode
                            ? "kWh consumed cannot be negative."
                            : `Current reading must be at least ${prevReading} kWh.`}
                        </span>
                      ) : (
                        <>
                          <span className="text-muted">
                            Calculated:{" "}
                            <strong className="font-mono font-medium text-ink tabular-nums">
                              {hasElectricityUsageInput
                                ? formatMeterReading(consumedKwh)
                                : "0.00 kWh"}
                            </strong>
                            {" × "}
                            <span className="font-mono tabular-nums">
                              {formatKwhRate(rateNum)}
                            </span>
                          </span>
                          <span className="font-mono font-semibold text-ink tabular-nums">
                            {formatPHP(electricitySubtotal)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>

              {/* 4. Recurring & Additional Charges */}
              <div className="space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-ink">
                    Recurring &amp; additional charges
                  </h2>
                  <button
                    type="button"
                    onClick={addCustomLine}
                    disabled={isPending}
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add custom item
                  </button>
                </div>

                {recurringItems.length > 0 ? (
                  <div className="space-y-2.5">
                    {recurringItems.map((item) => (
                      <div
                        key={item.id}
                        className={`grid items-center gap-2 sm:grid-cols-12 ${
                          item.enabled ? "" : "opacity-50"
                        }`}
                      >
                        <label className="flex items-center gap-2 sm:col-span-4">
                          <input
                            type="checkbox"
                            checked={item.enabled}
                            disabled={isPending}
                            onChange={(e) =>
                              setRecurringItems((prev) =>
                                prev.map((c) =>
                                  c.id === item.id
                                    ? { ...c, enabled: e.target.checked }
                                    : c
                                )
                              )
                            }
                            className="h-4 w-4 rounded border-border accent-accent"
                          />
                          <input
                            type="text"
                            value={item.label}
                            disabled={!item.enabled || isPending}
                            onChange={(e) =>
                              setRecurringItems((prev) =>
                                prev.map((c) =>
                                  c.id === item.id
                                    ? { ...c, label: e.target.value }
                                    : c
                                )
                              )
                            }
                            className={INPUT_CLS}
                          />
                        </label>

                        <div className="sm:col-span-2">
                          <select
                            disabled={!item.enabled || isPending}
                            value={item.billingMode}
                            onChange={(e) => {
                              const mode = e.target.value as ItemBillingMode;
                              setRecurringItems((prev) =>
                                prev.map((c) =>
                                  c.id === item.id
                                    ? {
                                        ...c,
                                        billingMode: mode,
                                        coveragePeriod:
                                          computeDefaultCoveragePeriod(
                                            billingPeriodStart,
                                            mode
                                          ),
                                      }
                                    : c
                                )
                              );
                            }}
                            className={`${INPUT_CLS} px-2`}
                          >
                            <option value="postpaid">Postpaid</option>
                            <option value="prepaid">Prepaid</option>
                            <option value="one_time">One-time</option>
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <input
                            type="date"
                            disabled={!item.enabled || isPending}
                            value={item.dueDate}
                            onChange={(e) =>
                              setRecurringItems((prev) =>
                                prev.map((c) =>
                                  c.id === item.id
                                    ? { ...c, dueDate: e.target.value }
                                    : c
                                )
                              )
                            }
                            className={`${INPUT_CLS} px-2 font-mono tabular-nums`}
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <div className={WRAP_CLS}>
                            <span className="border-r border-border bg-canvas px-2 font-mono text-xs text-muted">
                              ₱
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              disabled={!item.enabled || isPending}
                              value={item.amount}
                              onChange={(e) =>
                                setRecurringItems((prev) =>
                                  prev.map((c) =>
                                    c.id === item.id
                                      ? { ...c, amount: e.target.value }
                                      : c
                                  )
                                )
                              }
                              className="h-full w-full bg-transparent px-2 text-right font-mono text-xs font-medium text-ink tabular-nums focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {customItems.length > 0 ? (
                  <div className="space-y-2.5 pt-1">
                    {customItems.map((item) => (
                      <div
                        key={item.id}
                        className="grid items-center gap-2 sm:grid-cols-12"
                      >
                        <div className="sm:col-span-5">
                          <input
                            type="text"
                            required
                            disabled={isPending}
                            value={item.description}
                            onChange={(e) =>
                              setCustomItems((prev) =>
                                prev.map((c) =>
                                  c.id === item.id
                                    ? { ...c, description: e.target.value }
                                    : c
                                )
                              )
                            }
                            placeholder="Description (use - amount for credit)"
                            className={INPUT_CLS}
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <input
                            type="date"
                            disabled={isPending}
                            value={item.dueDate}
                            onChange={(e) =>
                              setCustomItems((prev) =>
                                prev.map((c) =>
                                  c.id === item.id
                                    ? { ...c, dueDate: e.target.value }
                                    : c
                                )
                              )
                            }
                            className={`${INPUT_CLS} px-2 font-mono tabular-nums`}
                          />
                        </div>

                        <div className="flex items-center gap-1.5 sm:col-span-4">
                          <div className={`${WRAP_CLS} flex-1`}>
                            <span className="border-r border-border bg-canvas px-2 font-mono text-xs text-muted">
                              ₱
                            </span>
                            <input
                              type="number"
                              step="0.01"
                              required
                              disabled={isPending}
                              value={item.amount}
                              onChange={(e) =>
                                setCustomItems((prev) =>
                                  prev.map((c) =>
                                    c.id === item.id
                                      ? { ...c, amount: e.target.value }
                                      : c
                                  )
                                )
                              }
                              placeholder="0.00"
                              className="h-full w-full bg-transparent px-2 text-right font-mono text-xs font-medium text-ink tabular-nums focus:outline-none"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setCustomItems((prev) =>
                                prev.filter((c) => c.id !== item.id)
                              )
                            }
                            aria-label="Remove item"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted hover:bg-status-overdue-bg hover:text-status-overdue-text"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {recurringItems.length === 0 && customItems.length === 0 ? (
                  <p className="text-xs text-muted">
                    No recurring or custom items on this statement.
                  </p>
                ) : null}
              </div>

              {/* 5. Notes & Optional Past Settlement */}
              <div className="space-y-4 p-5">
                <div className="space-y-1">
                  <label
                    htmlFor="bill-notes"
                    className="block text-xs font-medium text-muted"
                  >
                    Notes (optional)
                  </label>
                  <textarea
                    id="bill-notes"
                    rows={2}
                    disabled={isPending}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Payment instructions or remarks..."
                    className="w-full rounded-md border border-[#CBD5DC] bg-surface px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                  />
                </div>

                {recordMode === "historical" ? (
                  <div className="space-y-3 rounded-lg border border-[#F07C24]/25 bg-[#FFFBEB]/60 p-3.5">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#1B2633]">
                      <input
                        type="checkbox"
                        checked={isAlreadyPaid}
                        disabled={
                          isPending || (includeElectricity && isPendingMeter)
                        }
                        onChange={(e) => {
                          setIsAlreadyPaid(e.target.checked);
                          if (e.target.checked && !historicalPaidAt) {
                            setHistoricalPaidAt(
                              baseRentDueDate ||
                                electricityDueDate ||
                                defaultDueDate
                            );
                          }
                        }}
                        className="h-4 w-4 rounded border-[#DDE5E8] accent-[#1E2B3A]"
                      />
                      Mark as already paid
                    </label>

                    {isAlreadyPaid ? (
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1">
                          <label
                            htmlFor="hist-paid-at"
                            className="block text-[11px] font-medium text-[#4B5D6B]"
                          >
                            Payment date (opt.)
                          </label>
                          <input
                            id="hist-paid-at"
                            type="date"
                            disabled={isPending}
                            value={historicalPaidAt}
                            onChange={(e) => setHistoricalPaidAt(e.target.value)}
                            className={`${INPUT_CLS} font-mono tabular-nums`}
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="hist-method"
                            className="block text-[11px] font-medium text-[#4B5D6B]"
                          >
                            Payment method
                          </label>
                          <select
                            id="hist-method"
                            required
                            disabled={isPending}
                            value={historicalPaymentMethod}
                            onChange={(e) =>
                              setHistoricalPaymentMethod(e.target.value)
                            }
                            className={INPUT_CLS}
                          >
                            {PAYMENT_METHODS.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="hist-ref"
                            className="block text-[11px] font-medium text-[#4B5D6B]"
                          >
                            Reference # (opt.)
                          </label>
                          <input
                            id="hist-ref"
                            type="text"
                            disabled={isPending}
                            value={historicalRefNo}
                            onChange={(e) => setHistoricalRefNo(e.target.value)}
                            placeholder="Optional"
                            className={`${INPUT_CLS} font-mono`}
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </form>

        {/* RIGHT: Clean Minimal Summary */}
        <aside className="xl:sticky xl:top-6">
          <div className="glass-card rounded-2xl">
            <div className="border-b border-border px-5 py-4">
              <p className="text-xs font-medium text-muted">Summary</p>
              {selectedUnit ? (
                <div className="mt-1">
                  <p className="text-sm font-semibold text-ink">
                    {selectedUnit.unit_code} ·{" "}
                    {selectedUnit.rentee?.full_name ?? "Rentee"}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-muted tabular-nums">
                    {billingPeriodStart} → {billingPeriodEnd}
                  </p>
                </div>
              ) : (
                <p className="mt-1 text-xs text-muted">
                  Select a unit to preview charges.
                </p>
              )}
            </div>

            {selectedUnit ? (
              <>
                <div className="divide-y divide-border px-5">
                  {sortedPreviewGroups.map(([groupDate, group]) => (
                    <div key={groupDate} className="space-y-2 py-3.5">
                      <div className="flex items-center justify-between text-[11px] text-muted">
                        <span className="font-mono tabular-nums">
                          Due {formatReadableDate(groupDate)}
                        </span>
                        {sortedPreviewGroups.length > 1 ? (
                          <span className="font-mono font-medium text-ink tabular-nums">
                            {formatPHP(group.subtotal)}
                          </span>
                        ) : null}
                      </div>

                      {group.items.map((item) => (
                        <div
                          key={item.key}
                          className="flex items-start justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink">
                              {item.label}
                            </p>
                            <p className="text-[11px] text-muted">
                              {MODE_LABEL[item.billingMode]}
                              {item.coveragePeriod
                                ? ` · ${item.coveragePeriod}`
                                : ""}
                            </p>
                            {item.subDetail ? (
                              <p className="font-mono text-[10px] text-muted tabular-nums">
                                {item.subDetail}
                              </p>
                            ) : null}
                          </div>

                          <span
                            className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${
                              item.isPendingMeter
                                ? "text-status-pending-text"
                                : item.amount < 0
                                  ? "text-status-paid-text"
                                  : "text-ink"
                            }`}
                          >
                            {item.isPendingMeter
                              ? "Pending"
                              : formatPHP(item.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>

                <div className="space-y-3.5 border-t border-border bg-canvas/45 px-5 py-4">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-medium text-muted">
                      Total
                    </span>
                    <span className="font-mono text-xl font-semibold text-ink tabular-nums">
                      {formatPHP(grandTotal)}
                    </span>
                  </div>

                  {sortedPreviewGroups.length >= 2 ? (
                    <div className="space-y-1.5 rounded-md border border-border bg-surface p-2.5 text-xs">
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="radio"
                          name="statement-split-mode"
                          checked={statementSplitMode === "combined"}
                          onChange={() => setStatementSplitMode("combined")}
                          className="accent-accent"
                        />
                        <span>One statement ({sortedPreviewGroups.length} due dates)</span>
                      </label>
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="radio"
                          name="statement-split-mode"
                          checked={statementSplitMode === "split"}
                          onChange={() => setStatementSplitMode("split")}
                          className="accent-accent"
                        />
                        <span>
                          Split into {sortedPreviewGroups.length} separate statements
                        </span>
                      </label>
                    </div>
                  ) : null}

                  <button
                    type="submit"
                    form="dynamic-bill-builder-form"
                    disabled={
                      isPending ||
                      electricityReadingInvalid ||
                      electricityRateInvalid ||
                      previewItems.length === 0
                    }
                    className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-md px-4 text-xs font-semibold text-white transition-colors disabled:opacity-60 ${
                      recordMode === "historical"
                        ? "bg-[#1E2B3A] hover:bg-[#273749]"
                        : "bg-[#158A82] hover:bg-[#0F6D67]"
                    }`}
                  >
                    {isPending ? (
                      <>
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          aria-hidden="true"
                        />
                        Saving...
                      </>
                    ) : recordMode === "historical" ? (
                      statementSplitMode === "split" &&
                      sortedPreviewGroups.length >= 2 ? (
                        `Save ${sortedPreviewGroups.length} past records`
                      ) : (
                        "Save past record"
                      )
                    ) : statementSplitMode === "split" &&
                      sortedPreviewGroups.length >= 2 ? (
                      `Create ${sortedPreviewGroups.length} statements`
                    ) : (
                      "Create statement"
                    )}
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
