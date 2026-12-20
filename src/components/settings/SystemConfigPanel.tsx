"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Search,
  SlidersHorizontal,
  Pencil,
  RotateCcw,
  X,
  Check,
  PanelLeft,
  LayoutGrid,
  ShieldAlert,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";

export interface SystemConfigValues {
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

export const DEFAULT_SYSTEM_CONFIG: SystemConfigValues = {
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

type ConfigCategory = "Sidebar & Layout" | "Display & Pagination" | "Request Form Rules" | "Business Rules & Alerts";

interface ConfigItemDef {
  key: keyof SystemConfigValues;
  category: ConfigCategory;
  label: string;
  description: string;
  type: "number" | "boolean" | "select";
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: Array<{ value: number; label: string }>;
  livePreview?: boolean;
}

const CONFIG_ITEMS: ConfigItemDef[] = [
  // Sidebar & Layout
  {
    key: "sidebarWidthPx",
    category: "Sidebar & Layout",
    label: "Sidebar Width",
    description: "Adjust the expanded desktop sidebar width (default 224 px).",
    type: "number",
    unit: "px",
    min: 180,
    max: 320,
    step: 4,
    livePreview: true,
  },
  {
    key: "sidebarFontSizePx",
    category: "Sidebar & Layout",
    label: "Sidebar Font Size",
    description: "Adjust text size for sidebar menu links (default 12.5 px).",
    type: "number",
    unit: "px",
    min: 11,
    max: 15,
    step: 0.5,
    livePreview: true,
  },
  {
    key: "sidebarSectionGapPx",
    category: "Sidebar & Layout",
    label: "Section Spacing",
    description: "Vertical gap between sidebar groups/sections (default 12 px).",
    type: "number",
    unit: "px",
    min: 4,
    max: 24,
    step: 1,
    livePreview: true,
  },
  {
    key: "sidebarItemGapPx",
    category: "Sidebar & Layout",
    label: "Page / Item Spacing",
    description: "Vertical gap between individual page links inside a section (default 4 px).",
    type: "number",
    unit: "px",
    min: 0,
    max: 12,
    step: 1,
    livePreview: true,
  },
  {
    key: "sidebarItemPaddingPx",
    category: "Sidebar & Layout",
    label: "Item Height (Padding)",
    description: "Top & bottom padding of each sidebar navigation item (default 6 px).",
    type: "number",
    unit: "px",
    min: 3,
    max: 12,
    step: 1,
    livePreview: true,
  },

  // Display & Pagination
  {
    key: "defaultMaxRows",
    category: "Display & Pagination",
    label: "Default Max Rows Per Page",
    description: "Default pagination row count across data tables (users can override per table).",
    type: "select",
    options: [
      { value: 25, label: "25 rows" },
      { value: 50, label: "50 rows (Default)" },
      { value: 100, label: "100 rows" },
      { value: 200, label: "200 rows" },
    ],
  },

  // Request Form Rules
  {
    key: "requireMtr",
    category: "Request Form Rules",
    label: "Require Meters (MTR)",
    description: "Make Meters (MTR) mandatory when creating or editing transport requests (default OFF).",
    type: "boolean",
  },
  {
    key: "requireBoxCount",
    category: "Request Form Rules",
    label: "Require Box Count",
    description: "Make Box Count mandatory on transport request forms.",
    type: "boolean",
  },
  {
    key: "requireKg",
    category: "Request Form Rules",
    label: "Require Weight (KG)",
    description: "Make Weight (KG) mandatory on transport request forms.",
    type: "boolean",
  },
  {
    key: "requireInvoiceNo",
    category: "Request Form Rules",
    label: "Require Invoice Number(s)",
    description: "Make Invoice Number(s) mandatory when submitting transport requests (default OFF).",
    type: "boolean",
  },

  // Business Rules & Alerts
  {
    key: "cbmBoxFactor",
    category: "Business Rules & Alerts",
    label: "CBM Per Box Factor",
    description: "Standard volume factor per carton used when auto-calculating CBM from boxes.",
    type: "number",
    unit: "m³",
    min: 0.001,
    max: 5,
    step: 0.001,
  },
  {
    key: "varianceAlertKm",
    category: "Business Rules & Alerts",
    label: "KM Variance Alert Threshold",
    description: "Highlight trips when Actual KM deviates from Route KM beyond this limit.",
    type: "number",
    unit: "KM",
    min: 0,
    max: 500,
    step: 1,
  },
  {
    key: "requireVarianceReason",
    category: "Business Rules & Alerts",
    label: "Require Variance Reason",
    description: "Require a reason when a user enters an Actual KM that differs from Route KM.",
    type: "boolean",
  },
  {
    key: "enforceLeadTimeRule",
    category: "Business Rules & Alerts",
    label: "1-Day Advance Request Lead-Time",
    description: "Enforce 1-day advance notice rule when submitting new transport requests.",
    type: "boolean",
  },
];

const CATEGORY_ORDER: ConfigCategory[] = [
  "Sidebar & Layout",
  "Display & Pagination",
  "Request Form Rules",
  "Business Rules & Alerts",
];

function getCategoryIcon(cat: ConfigCategory) {
  if (cat === "Sidebar & Layout") return <PanelLeft className="w-3.5 h-3.5 text-indigo-600" />;
  if (cat === "Display & Pagination") return <LayoutGrid className="w-3.5 h-3.5 text-blue-600" />;
  return <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />;
}

function broadcastRules(rules: SystemConfigValues) {
  try {
    sessionStorage.setItem("vms_default_max_rows", String(rules.defaultMaxRows));
    window.dispatchEvent(new CustomEvent("str-vms-system-rules-updated", { detail: rules }));
  } catch {
    // ignore
  }
}

export const SystemConfigPanel: React.FC = () => {
  const toast = useToast();
  const [config, setConfig] = useState<SystemConfigValues>(DEFAULT_SYSTEM_CONFIG);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [resettingAll, setResettingAll] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [editingItem, setEditingItem] = useState<ConfigItemDef | null>(null);
  const [modalValue, setModalValue] = useState<number | boolean>(0);

  useEffect(() => {
    let active = true;
    fetch("/api/settings/system-rules")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.success && d.rules) {
          const merged = { ...DEFAULT_SYSTEM_CONFIG, ...d.rules };
          setConfig(merged);
          broadcastRules(merged);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const persistPatch = async (patch: Partial<SystemConfigValues>, label: string, keyId: string) => {
    setSavingKey(keyId);
    const optimistic = { ...config, ...patch };
    setConfig(optimistic);
    broadcastRules(optimistic);

    try {
      const res = await fetch("/api/settings/system-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to save setting");
      }
      const saved = { ...DEFAULT_SYSTEM_CONFIG, ...data.rules };
      setConfig(saved);
      broadcastRules(saved);
      toast.success(`${label} updated.`);
      return true;
    } catch (err: any) {
      // Reload actual server state on failure
      fetch("/api/settings/system-rules")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.success && d.rules) {
            const reverted = { ...DEFAULT_SYSTEM_CONFIG, ...d.rules };
            setConfig(reverted);
            broadcastRules(reverted);
          }
        })
        .catch(() => {});
      toast.error(err?.message || "Failed to save configuration.");
      return false;
    } finally {
      setSavingKey(null);
    }
  };

  const handleResetAll = async () => {
    setResettingAll(true);
    try {
      const res = await fetch("/api/settings/system-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(DEFAULT_SYSTEM_CONFIG),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to reset defaults");
      }
      const saved = { ...DEFAULT_SYSTEM_CONFIG, ...data.rules };
      setConfig(saved);
      broadcastRules(saved);
      toast.success("All configurations reset to defaults.");
    } catch (err: any) {
      toast.error(err?.message || "Error resetting defaults.");
    } finally {
      setResettingAll(false);
    }
  };

  const openEditModal = (item: ConfigItemDef) => {
    setEditingItem(item);
    setModalValue(config[item.key]);
  };

  const closeEditModal = () => {
    // Re-apply persisted value in case user previewed slider without saving
    broadcastRules(config);
    setEditingItem(null);
  };

  const handleModalSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    const ok = await persistPatch(
      { [editingItem.key]: modalValue } as Partial<SystemConfigValues>,
      editingItem.label,
      editingItem.key
    );
    if (ok) {
      setEditingItem(null);
    }
  };

  const handleModalPreviewChange = (val: number | boolean) => {
    setModalValue(val);
    if (editingItem?.livePreview) {
      broadcastRules({ ...config, [editingItem.key]: val });
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return CONFIG_ITEMS;
    return CONFIG_ITEMS.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const formatValueBadge = (item: ConfigItemDef) => {
    const val = config[item.key];
    if (item.type === "boolean") {
      return val ? "ON" : "OFF";
    }
    if (item.type === "select") {
      return `${val} rows`;
    }
    return `${val}${item.unit ? ` ${item.unit}` : ""}`;
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden flex flex-col flex-1 min-h-0">
      {/* Header Toolbar */}
      <div className="px-3.5 py-2.5 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-slate-50/70">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-gray-900 leading-tight truncate">System Config</h3>
            <p className="text-[11px] text-gray-500 leading-tight truncate hidden sm:block">
              Compact global layout, sidebar spacing, pagination &amp; business rule controls
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative w-44 sm:w-56">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search config..."
              className="w-full h-8 pl-8 pr-2.5 text-xs bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <button
            type="button"
            onClick={handleResetAll}
            disabled={resettingAll || loading}
            className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-white hover:bg-rose-50 text-gray-600 hover:text-rose-700 border border-gray-200 hover:border-rose-200 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            title="Reset all configs to defaults"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{resettingAll ? "Resetting..." : "Reset Defaults"}</span>
          </button>
        </div>
      </div>

      {/* Scrollable Point-by-Point List */}
      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-gray-100">
        {loading ? (
          <div className="p-8 text-center text-xs text-gray-400 font-medium">
            Loading configurations...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-8 text-center text-xs text-gray-400 font-medium">
            No matching configuration items found.
          </div>
        ) : (
          CATEGORY_ORDER.map((cat) => {
            const items = filteredItems.filter((i) => i.category === cat);
            if (items.length === 0) return null;
            return (
              <div key={cat}>
                {/* Category Header */}
                <div className="px-3.5 py-1.5 bg-slate-100/90 border-b border-slate-200 flex items-center gap-2 sticky top-0 z-10">
                  {getCategoryIcon(cat)}
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                    {cat}
                  </span>
                  <span className="text-[10px] font-bold text-slate-500 bg-white px-1.5 py-0.5 rounded border border-slate-200 ml-auto tabular-nums">
                    {items.length}
                  </span>
                </div>

                {/* Rows */}
                <div className="divide-y divide-gray-100">
                  {items.map((item) => {
                    const isSaving = savingKey === item.key;
                    const val = config[item.key];
                    const defaultVal = DEFAULT_SYSTEM_CONFIG[item.key];
                    const isModified = val !== defaultVal;

                    return (
                      <div
                        key={item.key}
                        className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/80 transition-colors"
                      >
                        {/* Left: Point title + short hint */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-gray-900">{item.label}</span>
                            {isModified && (
                              <span className="text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                Custom
                              </span>
                            )}
                            {item.livePreview && (
                              <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Live
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-gray-500 leading-snug truncate" title={item.description}>
                            {item.description}
                          </p>
                        </div>

                        {/* Right: Quick inline control + Edit Popup trigger */}
                        <div className="flex items-center gap-2 shrink-0 justify-end">
                          {item.type === "boolean" ? (
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() =>
                                persistPatch(
                                  { [item.key]: !val } as Partial<SystemConfigValues>,
                                  item.label,
                                  item.key
                                )
                              }
                              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                                val ? "bg-indigo-600" : "bg-gray-300"
                              }`}
                              title={val ? "Click to turn OFF" : "Click to turn ON"}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                  val ? "translate-x-6" : "translate-x-1"
                                }`}
                              />
                            </button>
                          ) : item.type === "select" ? (
                            <select
                              disabled={isSaving}
                              value={Number(val)}
                              onChange={(e) =>
                                persistPatch(
                                  { [item.key]: Number(e.target.value) } as Partial<SystemConfigValues>,
                                  item.label,
                                  item.key
                                )
                              }
                              className="h-7 px-2 text-xs font-semibold border border-gray-300 rounded-lg bg-white text-gray-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                            >
                              {(item.options || []).map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <div className="flex items-center gap-2">
                              {item.livePreview && (
                                <input
                                  type="range"
                                  min={item.min}
                                  max={item.max}
                                  step={item.step}
                                  value={Number(val)}
                                  onChange={(e) => {
                                    const next = Number(e.target.value);
                                    const preview = { ...config, [item.key]: next };
                                    setConfig(preview);
                                    broadcastRules(preview);
                                  }}
                                  onMouseUp={(e) => {
                                    const next = Number((e.target as HTMLInputElement).value);
                                    persistPatch(
                                      { [item.key]: next } as Partial<SystemConfigValues>,
                                      item.label,
                                      item.key
                                    );
                                  }}
                                  onTouchEnd={(e) => {
                                    const next = Number((e.target as HTMLInputElement).value);
                                    persistPatch(
                                      { [item.key]: next } as Partial<SystemConfigValues>,
                                      item.label,
                                      item.key
                                    );
                                  }}
                                  className="w-24 sm:w-28 accent-indigo-600 cursor-pointer"
                                  title="Drag to adjust & release to save"
                                />
                              )}
                              <span className="min-w-[64px] text-center text-xs font-mono font-bold px-2 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 tabular-nums">
                                {formatValueBadge(item)}
                              </span>
                            </div>
                          )}

                          {/* Edit in Popup Button */}
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="h-7 w-7 inline-flex items-center justify-center rounded-lg bg-white hover:bg-indigo-50 text-gray-500 hover:text-indigo-700 border border-gray-200 hover:border-indigo-200 transition cursor-pointer"
                            title={`Edit ${item.label}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Edit Configuration Popup Modal */}
      {editingItem && (
        <div className="fixed inset-0 !mt-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleModalSave}
            className="bg-white rounded-2xl border border-gray-200 shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between bg-slate-50">
              <div>
                <h4 className="text-sm font-bold text-gray-900">{editingItem.label}</h4>
                <p className="text-[11px] text-gray-500">{editingItem.category}</p>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-200/70 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-gray-600 leading-relaxed">{editingItem.description}</p>

              {editingItem.type === "boolean" ? (
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="font-bold text-gray-800">Status</span>
                  <button
                    type="button"
                    onClick={() => handleModalPreviewChange(!modalValue)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-xs transition cursor-pointer ${
                      modalValue
                        ? "bg-indigo-600 text-white"
                        : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                    }`}
                  >
                    {modalValue ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                    {modalValue ? "ENABLED (ON)" : "DISABLED (OFF)"}
                  </button>
                </div>
              ) : editingItem.type === "select" ? (
                <div className="space-y-1.5">
                  <label className="font-bold text-gray-700 block">Select Value</label>
                  <select
                    value={Number(modalValue)}
                    onChange={(e) => handleModalPreviewChange(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {(editingItem.options || []).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={editingItem.min}
                      max={editingItem.max}
                      step={editingItem.step}
                      value={Number(modalValue)}
                      onChange={(e) => handleModalPreviewChange(Number(e.target.value))}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-xl font-mono font-bold text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    {editingItem.unit && (
                      <span className="px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 font-bold text-slate-700">
                        {editingItem.unit}
                      </span>
                    )}
                  </div>

                  {editingItem.min !== undefined && editingItem.max !== undefined && (
                    <div className="space-y-1">
                      <input
                        type="range"
                        min={editingItem.min}
                        max={editingItem.max}
                        step={editingItem.step}
                        value={Number(modalValue)}
                        onChange={(e) => handleModalPreviewChange(Number(e.target.value))}
                        className="w-full accent-indigo-600 cursor-pointer"
                      />
                      <div className="flex justify-between text-[10.5px] text-gray-400 font-mono">
                        <span>
                          Min: {editingItem.min}
                          {editingItem.unit ? ` ${editingItem.unit}` : ""}
                        </span>
                        <span>
                          Default: {String(DEFAULT_SYSTEM_CONFIG[editingItem.key])}
                          {editingItem.unit ? ` ${editingItem.unit}` : ""}
                        </span>
                        <span>
                          Max: {editingItem.max}
                          {editingItem.unit ? ` ${editingItem.unit}` : ""}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-4 py-3 border-t border-gray-100 bg-slate-50 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleModalPreviewChange(DEFAULT_SYSTEM_CONFIG[editingItem.key])}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-gray-600 hover:text-gray-900 hover:bg-gray-200/70 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Default
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingKey === editingItem.key}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {savingKey === editingItem.key ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
