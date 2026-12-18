import { prisma } from "@/lib/prisma";

export const DEFAULT_DIESEL_RATE = 382.0;

export interface CurrentFuelRateInfo {
  periodMonth: string;
  dieselRate: number;
  isAutoCarried: boolean;
  carriedFrom: string | null;
  isLocked: boolean;
  notes: string | null;
}

export function getCurrentPeriodMonth(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
  }).format(date);
}

/**
 * Ensures a MonthlyFuelRate row exists for the current YYYY-MM.
 * If missing, automatically carries forward the most recent previous month's rate
 * (or DEFAULT_DIESEL_RATE if no historical rates exist).
 */
export async function ensureCurrentMonthFuelRate(): Promise<CurrentFuelRateInfo> {
  const periodMonth = getCurrentPeriodMonth();

  try {
    const existing = await prisma.monthlyFuelRate.findUnique({
      where: { periodMonth },
    });

    if (existing) {
      return {
        periodMonth,
        dieselRate: Number(existing.dieselRate),
        isAutoCarried: existing.notes?.startsWith("Auto-carried forward") ?? false,
        carriedFrom: null,
        isLocked: existing.isLocked === 1,
        notes: existing.notes,
      };
    }

    const latestPrev = await prisma.monthlyFuelRate.findFirst({
      where: { periodMonth: { lt: periodMonth } },
      orderBy: { periodMonth: "desc" },
    });

    const rateToCarry = latestPrev ? Number(latestPrev.dieselRate) : DEFAULT_DIESEL_RATE;
    const notes = latestPrev
      ? `Auto-carried forward from ${latestPrev.periodMonth}`
      : "System default initial rate";

    const created = await prisma.monthlyFuelRate.upsert({
      where: { periodMonth },
      create: {
        periodMonth,
        dieselRate: rateToCarry,
        notes,
        isLocked: 0,
      },
      update: {},
    });

    return {
      periodMonth,
      dieselRate: Number(created.dieselRate),
      isAutoCarried: true,
      carriedFrom: latestPrev?.periodMonth ?? null,
      isLocked: created.isLocked === 1,
      notes: created.notes,
    };
  } catch (err) {
    console.error("[ensureCurrentMonthFuelRate] Error:", err);
    return {
      periodMonth,
      dieselRate: DEFAULT_DIESEL_RATE,
      isAutoCarried: false,
      carriedFrom: null,
      isLocked: false,
      notes: null,
    };
  }
}

/**
 * Ensures the current month's rate exists and returns a lookup map of all
 * monthly fuel rates keyed by "YYYY-MM".
 */
export async function getFuelRateMap(): Promise<{
  map: Record<string, number>;
  currentMonth: string;
  currentRate: number;
}> {
  const current = await ensureCurrentMonthFuelRate();
  const map: Record<string, number> = {
    [current.periodMonth]: current.dieselRate,
  };

  try {
    const allRates = await prisma.monthlyFuelRate.findMany({
      orderBy: { periodMonth: "desc" },
    });
    for (const r of allRates) {
      map[r.periodMonth] = Number(r.dieselRate);
    }
  } catch (err) {
    console.error("[getFuelRateMap] Error:", err);
  }

  return {
    map,
    currentMonth: current.periodMonth,
    currentRate: current.dieselRate,
  };
}
