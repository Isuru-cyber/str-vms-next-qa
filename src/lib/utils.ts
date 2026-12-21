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
  | "today"
  | "this_week"
  | "this_month"
  | "last_month"
  | "custom";

export function resolveReportDateRange(
  mode: ReportDateRangeMode,
  selectedMonth: string,
  customFrom: string,
  customTo: string
): { startDate: string; endDate: string } | null {
  const slNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Colombo" }));
  const y = slNow.getFullYear();
  const m = slNow.getMonth() + 1;
  const d = slNow.getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  const fmt = (dt: Date) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;

  if (mode === "by_month") {
    const target = selectedMonth || `${y}-${pad(m)}`;
    const [my, mm] = target.split("-").map(Number);
    if (!my || !mm) return null;
    const lastDay = new Date(my, mm, 0).getDate();
    return {
      startDate: `${my}-${pad(mm)}-01`,
      endDate: `${my}-${pad(mm)}-${pad(lastDay)}`,
    };
  }
  if (mode === "today") {
    const t = `${y}-${pad(m)}-${pad(d)}`;
    return { startDate: t, endDate: t };
  }
  if (mode === "this_week") {
    const dayOfWeek = slNow.getDay() || 7;
    const start = new Date(y, m - 1, d - dayOfWeek + 1);
    const end = new Date(y, m - 1, d);
    return { startDate: fmt(start), endDate: fmt(end) };
  }
  if (mode === "this_month") {
    const lastDay = new Date(y, m, 0).getDate();
    return {
      startDate: `${y}-${pad(m)}-01`,
      endDate: `${y}-${pad(m)}-${pad(lastDay)}`,
    };
  }
  if (mode === "last_month") {
    const start = new Date(y, m - 2, 1);
    const end = new Date(y, m - 1, 0);
    return { startDate: fmt(start), endDate: fmt(end) };
  }
  if (mode === "custom") {
    if (!customFrom && !customTo) return null;
    const startDate = customFrom || customTo;
    const endDate = customTo || customFrom;
    return { startDate, endDate };
  }
  return null;
}

export function matchesReportDateFilter(
  dateVal: string | Date | null | undefined,
  mode: ReportDateRangeMode,
  selectedMonth: string,
  customFrom: string,
  customTo: string
): boolean {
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
