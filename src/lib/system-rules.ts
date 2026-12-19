import { prisma } from "@/lib/prisma";

export interface SystemRulesConfig {
  defaultMaxRows: number;
  cbmBoxFactor: number;
  varianceAlertKm: number;
  requireVarianceReason: boolean;
  enforceLeadTimeRule: boolean;
}

export const DEFAULT_SYSTEM_RULES: SystemRulesConfig = {
  defaultMaxRows: 50,
  cbmBoxFactor: 0.021,
  varianceAlertKm: 10,
  requireVarianceReason: false,
  enforceLeadTimeRule: true,
};

export async function getSystemRules(): Promise<SystemRulesConfig> {
  const rules: SystemRulesConfig = { ...DEFAULT_SYSTEM_RULES };
  try {
    const rows = await prisma.systemSetting.findMany({
      where: {
        settingKey: {
          in: [
            "default_max_rows",
            "cbm_box_factor",
            "variance_alert_km",
            "require_variance_reason",
            "enforce_lead_time_rule",
          ],
        },
      },
    });
    for (const r of rows) {
      if (r.settingKey === "default_max_rows") {
        const v = parseInt(r.settingValue, 10);
        if (!isNaN(v) && v >= 10 && v <= 500) rules.defaultMaxRows = v;
      } else if (r.settingKey === "cbm_box_factor") {
        const v = parseFloat(r.settingValue);
        if (!isNaN(v) && v > 0 && v <= 10) rules.cbmBoxFactor = v;
      } else if (r.settingKey === "variance_alert_km") {
        const v = parseFloat(r.settingValue);
        if (!isNaN(v) && v >= 0) rules.varianceAlertKm = v;
      } else if (r.settingKey === "require_variance_reason") {
        rules.requireVarianceReason = r.settingValue === "true" || r.settingValue === "1";
      } else if (r.settingKey === "enforce_lead_time_rule") {
        rules.enforceLeadTimeRule = r.settingValue !== "false" && r.settingValue !== "0";
      }
    }
  } catch (err) {
    console.error("[getSystemRules] Error:", err);
  }
  return rules;
}
