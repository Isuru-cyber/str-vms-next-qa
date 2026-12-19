import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/permissions";
import { ActivityLogger } from "@/lib/logger";
import { getSystemRules } from "@/lib/system-rules";

export async function GET() {
  try {
    const auth = await authorizeApi();
    if (auth.error) return auth.error;
    const rules = await getSystemRules();
    return NextResponse.json({ success: true, rules });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message || "Failed" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi({ superAdminOnly: true });
    if (auth.error) return auth.error;

    const body = await req.json();
    const updates: Array<{ key: string; value: string }> = [];

    if (body.defaultMaxRows !== undefined) {
      const v = parseInt(String(body.defaultMaxRows), 10);
      if (isNaN(v) || v < 10 || v > 500) {
        return NextResponse.json({ success: false, message: "Default Max Rows must be between 10 and 500." }, { status: 400 });
      }
      updates.push({ key: "default_max_rows", value: String(v) });
    }

    if (body.cbmBoxFactor !== undefined) {
      const v = parseFloat(String(body.cbmBoxFactor));
      if (isNaN(v) || v <= 0 || v > 10) {
        return NextResponse.json({ success: false, message: "CBM Box Factor must be a positive number." }, { status: 400 });
      }
      updates.push({ key: "cbm_box_factor", value: String(v) });
    }

    if (body.varianceAlertKm !== undefined) {
      const v = parseFloat(String(body.varianceAlertKm));
      if (isNaN(v) || v < 0) {
        return NextResponse.json({ success: false, message: "Variance Alert KM must be 0 or greater." }, { status: 400 });
      }
      updates.push({ key: "variance_alert_km", value: String(v) });
    }

    if (body.requireVarianceReason !== undefined) {
      updates.push({ key: "require_variance_reason", value: body.requireVarianceReason ? "true" : "false" });
    }

    if (body.enforceLeadTimeRule !== undefined) {
      updates.push({ key: "enforce_lead_time_rule", value: body.enforceLeadTimeRule ? "true" : "false" });
    }

    for (const u of updates) {
      await prisma.systemSetting.upsert({
        where: { settingKey: u.key },
        create: { settingKey: u.key, settingValue: u.value },
        update: { settingValue: u.value },
      });
    }

    await ActivityLogger.log(
      "SETTINGS",
      "UPDATE_SYSTEM_RULES",
      "SYSTEM_RULES",
      `Updated system rules: ${updates.map((u) => `${u.key}=${u.value}`).join(", ")}`,
      auth.user.id
    );

    return NextResponse.json({ success: true, rules: await getSystemRules() });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message || "Failed" }, { status: 500 });
  }
}
