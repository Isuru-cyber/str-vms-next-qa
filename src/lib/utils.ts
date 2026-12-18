import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number | string | null | undefined): string {
  const num = Number(amount) || 0;
  return `Rs. ${num.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatNumber(amount: number | string | null | undefined, decimals: number = 2): string {
  const num = Number(amount) || 0;
  return num.toLocaleString("en-LK", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export type ReportDateRangeMode =
  | "by_month"
  | "all"
  | "today"
  | "this_week"
  | "this_month"
  | "last_month"
  | "custom";

export function matchesReportDateFilter(
  dateVal: string | Date | null | undefined,
  mode: ReportDateRangeMode,
  selectedMonth: string,
  customFrom: string,
  customTo: string
): boolean {
  if (mode === "all") return true;
  if (!dateVal) return false;
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return false;

  if (mode === "by_month") {
    if (!selectedMonth) return true;
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return ym === selectedMonth;
  }

  const now = new Date();
  if (mode === "today") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return d >= start && d <= end;
  }

  if (mode === "this_week") {
    const dayOfWeek = now.getDay() || 7;
    const start = new Date(now);
    start.setDate(now.getDate() - dayOfWeek + 1);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    end.setMilliseconds(-1);
    return d >= start && d <= end;
  }

  if (mode === "this_month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    return d >= start && d <= end;
  }

  if (mode === "last_month") {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    return d >= start && d <= end;
  }

  if (mode === "custom") {
    if (customFrom) {
      const fromD = new Date(`${customFrom}T00:00:00`);
      if (d < fromD) return false;
    }
    if (customTo) {
      const toD = new Date(`${customTo}T23:59:59.999`);
      if (d > toD) return false;
    }
    return true;
  }

  return true;
}
