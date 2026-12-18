import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/permissions";
import { isAdmin } from "@/lib/permission-utils";
import { ActivityLogger } from "@/lib/logger";
import { getTripLockConfig } from "@/lib/trip-locks";

export async function GET() {
  try {
    const auth = await authorizeApi();
    if (auth.error) return auth.error;
    const config = await getTripLockConfig();
    return NextResponse.json({ success: true, config });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi();
    if (auth.error) return auth.error;
    if (!isAdmin(auth.user)) {
      return NextResponse.json({ success: false, message: "Admin access required" }, { status: 403 });
    }

    const body = await req.json();
    const { action, month, reopenDayLimit } = body;
    const current = await getTripLockConfig();

    if (action === "LOCK_MONTH" && month && /^\d{4}-\d{2}$/.test(month)) {
      const nextMonths = Array.from(new Set([...current.lockedMonths, month])).sort().reverse();
      await prisma.systemSetting.upsert({
        where: { settingKey: "locked_trip_months" },
        create: { settingKey: "locked_trip_months", settingValue: JSON.stringify(nextMonths) },
        update: { settingValue: JSON.stringify(nextMonths) },
      });
      await ActivityLogger.log("SETTINGS", "LOCK_MONTH", month, `Locked completed trips for month ${month}`, auth.user.id);
      return NextResponse.json({ success: true, config: await getTripLockConfig() });
    }

    if (action === "UNLOCK_MONTH" && month) {
      const nextMonths = current.lockedMonths.filter((m) => m !== month);
      await prisma.systemSetting.upsert({
        where: { settingKey: "locked_trip_months" },
        create: { settingKey: "locked_trip_months", settingValue: JSON.stringify(nextMonths) },
        update: { settingValue: JSON.stringify(nextMonths) },
      });
      await ActivityLogger.log("SETTINGS", "UNLOCK_MONTH", month, `Unlocked month ${month}`, auth.user.id);
      return NextResponse.json({ success: true, config: await getTripLockConfig() });
    }

    if (action === "SAVE_DAY_LIMIT") {
      const limitNum = parseInt(String(reopenDayLimit), 10);
      if (isNaN(limitNum) || limitNum < 0) {
        return NextResponse.json({ success: false, message: "Invalid day limit" }, { status: 400 });
      }
      await prisma.systemSetting.upsert({
        where: { settingKey: "reopen_day_limit" },
        create: { settingKey: "reopen_day_limit", settingValue: String(limitNum) },
        update: { settingValue: String(limitNum) },
      });
      await ActivityLogger.log("SETTINGS", "REOPEN_DAY_LIMIT", String(limitNum), `Updated trip reopen day limit to ${limitNum} days`, auth.user.id);
      return NextResponse.json({ success: true, config: await getTripLockConfig() });
    }

    return NextResponse.json({ success: false, message: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message || "Failed" }, { status: 500 });
  }
}
