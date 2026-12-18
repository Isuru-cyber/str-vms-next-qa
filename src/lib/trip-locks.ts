import { prisma } from "@/lib/prisma";
import type { TripLockConfig } from "@/lib/constants";

export function getPreviousPeriodMonth(now: Date = new Date()): string {
  const ym = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
  }).format(now);
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export async function getTripLockConfig(): Promise<TripLockConfig> {
  const previousMonth = getPreviousPeriodMonth();
  let reopenDayLimit = 3;
  let lockedMonths: string[] = [];

  try {
    const rows = await prisma.systemSetting.findMany({
      where: {
        settingKey: { in: ["reopen_day_limit", "locked_trip_months"] },
      },
    });

    for (const r of rows) {
      if (r.settingKey === "reopen_day_limit") {
        const parsed = parseInt(r.settingValue, 10);
        if (!isNaN(parsed) && parsed >= 0) reopenDayLimit = parsed;
      } else if (r.settingKey === "locked_trip_months") {
        try {
          const arr = JSON.parse(r.settingValue);
          if (Array.isArray(arr)) lockedMonths = arr.map(String);
        } catch {
          lockedMonths = [];
        }
      }
    }
  } catch (err) {
    console.error("[getTripLockConfig] Error:", err);
  }

  return {
    reopenDayLimit,
    lockedMonths,
    previousMonth,
    isPreviousMonthLocked: lockedMonths.includes(previousMonth),
  };
}
