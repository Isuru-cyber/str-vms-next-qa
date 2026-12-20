import { prisma } from "@/lib/prisma";

export interface SystemRulesConfig {
  defaultMaxRows: number;
  cbmBoxFactor: number;
  varianceAlertKm: number;
  requireVarianceReason: boolean;
  enforceLeadTimeRule: boolean;
  sidebarWidthPx: number;
  sidebarFontSizePx: number;
  sidebarSectionGapPx: number;
  sidebarItemGapPx: number;
  sidebarItemPaddingPx: number;
  requireMtr: boolean;
  requireBoxCount: boolean;
  requireKg: boolean;
  requireInvoiceNo: boolean;
}

export const DEFAULT_SYSTEM_RULES: SystemRulesConfig = {
  defaultMaxRows: 50,
  cbmBoxFactor: 0.021,
  varianceAlertKm: 10,
  requireVarianceReason: false,
  enforceLeadTimeRule: true,
  sidebarWidthPx: 224,
  sidebarFontSizePx: 12.5,
  sidebarSectionGapPx: 12,
  sidebarItemGapPx: 4,
  sidebarItemPaddingPx: 6,
  requireMtr: false,
  requireBoxCount: true,
  requireKg: true,
  requireInvoiceNo: false,
};

export const SYSTEM_RULE_KEYS = [
  "default_max_rows",
  "cbm_box_factor",
  "variance_alert_km",
  "require_variance_reason",
  "enforce_lead_time_rule",
  "sidebar_width_px",
  "sidebar_font_size_px",
  "sidebar_section_gap_px",
  "sidebar_item_gap_px",
  "sidebar_item_padding_px",
  "require_mtr",
  "require_box_count",
  "require_kg",
  "require_invoice_no",
];

function clampNum(raw: string, min: number, max: number, fallback: number, isInt = false): number {
  const v = isInt ? parseInt(raw, 10) : parseFloat(raw);
  if (isNaN(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

export async function getSystemRules(): Promise<SystemRulesConfig> {
  const rules: SystemRulesConfig = { ...DEFAULT_SYSTEM_RULES };
  try {
    const rows = await prisma.systemSetting.findMany({
      where: {
        settingKey: { in: SYSTEM_RULE_KEYS },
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
      } else if (r.settingKey === "sidebar_width_px") {
        rules.sidebarWidthPx = clampNum(r.settingValue, 180, 320, DEFAULT_SYSTEM_RULES.sidebarWidthPx, true);
      } else if (r.settingKey === "sidebar_font_size_px") {
        rules.sidebarFontSizePx = clampNum(r.settingValue, 11, 15, DEFAULT_SYSTEM_RULES.sidebarFontSizePx);
      } else if (r.settingKey === "sidebar_section_gap_px") {
        rules.sidebarSectionGapPx = clampNum(r.settingValue, 4, 24, DEFAULT_SYSTEM_RULES.sidebarSectionGapPx, true);
      } else if (r.settingKey === "sidebar_item_gap_px") {
        rules.sidebarItemGapPx = clampNum(r.settingValue, 0, 12, DEFAULT_SYSTEM_RULES.sidebarItemGapPx, true);
      } else if (r.settingKey === "sidebar_item_padding_px") {
        rules.sidebarItemPaddingPx = clampNum(r.settingValue, 3, 12, DEFAULT_SYSTEM_RULES.sidebarItemPaddingPx, true);
      } else if (r.settingKey === "require_mtr") {
        rules.requireMtr = r.settingValue === "true" || r.settingValue === "1";
      } else if (r.settingKey === "require_box_count") {
        rules.requireBoxCount = r.settingValue !== "false" && r.settingValue !== "0";
      } else if (r.settingKey === "require_kg") {
        rules.requireKg = r.settingValue !== "false" && r.settingValue !== "0";
      } else if (r.settingKey === "require_invoice_no") {
        rules.requireInvoiceNo = r.settingValue === "true" || r.settingValue === "1";
      }
    }
  } catch (err) {
    console.error("[getSystemRules] Error:", err);
  }
  return rules;
}
