"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import {
  Truck,
  ShieldCheck,
  Wifi,
  WifiOff,
  RefreshCw,
  LogIn,
  LogOut,
  Play,
  Square,
  RotateCcw,
  Edit3,
  Clock,
  AlertCircle,
  CheckCircle2,
  Languages,
  Smartphone,
} from "lucide-react";
import { LargeDateTimePicker } from "./LargeDateTimePicker";

interface ShuttleGateClientProps {
  initialVehicles: any[];
  initialPlants: any[];
  initialLogs: any[];
  user: any;
}

const OFFLINE_QUEUE_KEY = "str_vms_shuttle_offline_queue_v1";
const LANG_KEY = "str_vms_shuttle_lang";

const T = {
  si: {
    title: "ෂටල් ගේට්ටු පාලනය",
    subtitle: "වාහන ඇතුල්වීම සහ පිටවීම සටහන් කිරීම",
    plantLabel: "ඔබගේ Plant එක",
    selectPlant: "-- Plant එක තෝරන්න --",
    online: "Online",
    offline: "Offline (Local Save)",
    pendingSync: "Sync වීමට ඇත",
    syncNow: "දැන් Sync කරන්න",
    newEntryTitle: "නව වාහනයක් ඇතුල් වීම (Gate IN)",
    selectVehicle: "ලොරි අංකය තෝරන්න *",
    remarksPlaceholder: "සටහන් / Remarks (අත්‍යවශ්‍ය නොවේ)",
    gateInBtn: "ඇතුල් විය (Gate IN)",
    adjustTime: "වෙලාව වෙනස් කරන්න",
    activeTitle: "දැනට Plant එක ඇතුළේ ඇති වාහන",
    noActive: "දැනට Plant එක ඇතුළේ ෂටල් වාහන නොමැත.",
    loadStart: "Loading / Unloading ආරම්භය",
    loadEnd: "Loading / Unloading අවසන්",
    addReload: "+ නැවත පැටවීම (Reloading)",
    reloadStart: "Reloading ආරම්භය",
    reloadEnd: "Reloading අවසන්",
    gateOut: "පිටත් විය (Gate OUT)",
    nextPlant: "ඊළඟ Plant එක (අත්‍යවශ්‍ය නොවේ)",
    recentTitle: "අද දින සටහන්",
    editBtn: "වෙනස් කරන්න",
    minsLeft: "විනාඩි ඉතිරියි",
    locked15m: "විනාඩි 15 පසු වී ඇත",
    errSelectVehicle: "කරුණාකර පළමුව ලොරි අංකය තෝරන්න!",
    errSelectPlant: "කරුණාකර Plant එක තෝරන්න!",
    errReasonRequired: "වෙනස් කිරීමට හේතුව (Reason) ඇතුළත් කිරීම අනිවාර්යයි!",
    editModalTitle: "වැරදුණු දත්ත නිවැරදි කිරීම",
    reasonLabel: "වෙනස් කිරීමට හේතුව (අනිවාර්යයි) *",
    reasonPlaceholder: "උදා: වැරදි වාහනය තේරුණා / වෙලාව ප්‍රමාද වී සටහන් වුණා",
    saveChanges: "වෙනස්කම් සුරකින්න",
    cancel: "අවලංගු කරන්න",
    savedOnline: "සාර්ථකව සටහන් විය ✓",
    savedOffline: "Offline ලෙස Save විය — Data on වූ විගස Sync වේ!",
    pinTip: "Phone Home Screen එකට Add කර App එකක් ලෙස භාවිතා කරන්න.",
    inTime: "ඇතුල් වූ වෙලාව (IN)",
    loadStartShort: "Load ආරම්භය",
    loadEndShort: "Load අවසන්",
    reloadStartShort: "Reload ආරම්භය",
    reloadEndShort: "Reload අවසන්",
    outTime: "පිටත් වූ වෙලාව (OUT)",
  },
  en: {
    title: "Shuttle Gate Control",
    subtitle: "Capture Vehicle IN, Loading & OUT Times",
    plantLabel: "Your Plant",
    selectPlant: "-- Select Plant --",
    online: "Online",
    offline: "Offline (Local Save)",
    pendingSync: "Pending Sync",
    syncNow: "Sync Now",
    newEntryTitle: "New Vehicle Arrival (Gate IN)",
    selectVehicle: "Select Lorry Number *",
    remarksPlaceholder: "Remarks (Optional)",
    gateInBtn: "Mark Gate IN",
    adjustTime: "Adjust Time",
    activeTitle: "Vehicles Currently Inside Plant",
    noActive: "No shuttle lorries currently inside this plant.",
    loadStart: "Start Loading / Unloading",
    loadEnd: "End Loading / Unloading",
    addReload: "+ Add Reloading",
    reloadStart: "Start Reloading",
    reloadEnd: "End Reloading",
    gateOut: "Mark Gate OUT",
    nextPlant: "Next Destination Plant (Optional)",
    recentTitle: "Today's Entries",
    editBtn: "Edit",
    minsLeft: "m left",
    locked15m: "15m window expired",
    errSelectVehicle: "Please select a Lorry first!",
    errSelectPlant: "Please select a Plant!",
    errReasonRequired: "Edit Reason is mandatory!",
    editModalTitle: "Correct Entry (15-Min Window)",
    reasonLabel: "Reason for Edit (Mandatory) *",
    reasonPlaceholder: "e.g. Wrong lorry tapped / Entered late",
    saveChanges: "Save Changes",
    cancel: "Cancel",
    savedOnline: "Saved & Synced ✓",
    savedOffline: "Saved Offline — Will auto-sync when online!",
    pinTip: "Use browser 'Add to Home Screen' to pin as an app.",
    inTime: "Gate IN",
    loadStartShort: "Load Start",
    loadEndShort: "Load End",
    reloadStartShort: "Reload Start",
    reloadEndShort: "Reload End",
    outTime: "Gate OUT",
  },
};

function fmtTime(val?: string | Date | null) {
  if (!val) return "--:--";
  const d = new Date(val);
  if (isNaN(d.getTime())) return "--:--";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function ShuttleGateClient({
  initialVehicles,
  initialPlants,
  initialLogs,
  user,
}: ShuttleGateClientProps) {
  const [lang, setLang] = useState<"si" | "en">("si");
  const [isOnline, setIsOnline] = useState(true);
  const [logs, setLogs] = useState<any[]>(initialLogs);
  const [offlineQueue, setOfflineQueue] = useState<any[]>([]);
  const [syncing, setSyncing] = useState(false);

  // Default plant: user's first assigned plant if any
  const defaultPlantId =
    user?.plantIds && user.plantIds.length > 0 ? String(user.plantIds[0]) : initialPlants[0]?.id ? String(initialPlants[0].id) : "";
  const [selectedPlantId, setSelectedPlantId] = useState<string>(defaultPlantId);
  const isPlantLocked = user?.roleCode === "SECURITY_GATE" && user?.plantIds?.length === 1;

  // New Gate IN state
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>("");
  const [inRemarks, setInRemarks] = useState<string>("");
  const [customInTime, setCustomInTime] = useState<Date | null>(null);
  const [showInPicker, setShowInPicker] = useState(false);

  // Per-visit UI state (reloading toggle, nextPlant, remarks)
  const [reloadEnabledIds, setReloadEnabledIds] = useState<Record<number, boolean>>({});
  const [stageRemarks, setStageRemarks] = useState<Record<number, string>>({});
  const [nextPlants, setNextPlants] = useState<Record<number, string>>({});

  // Validation & feedback
  const [fieldErrors, setFieldErrors] = useState<{ vehicle?: boolean; plant?: boolean; reason?: boolean }>({});
  const [banner, setBanner] = useState<{ type: "error" | "success" | "warn"; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // 15-min Edit Modal state
  const [editingVisit, setEditingVisit] = useState<any | null>(null);
  const [editForm, setEditForm] = useState<any>({});
  const [editReason, setEditReason] = useState<string>("");
  const [activePickerField, setActivePickerField] = useState<string | null>(null);

  const t = T[lang];

  // Load saved language & offline queue on mount
  useEffect(() => {
    const savedLang = localStorage.getItem(LANG_KEY);
    if (savedLang === "en" || savedLang === "si") setLang(savedLang);

    try {
      const q = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]");
      if (Array.isArray(q)) setOfflineQueue(q);
    } catch {
      setOfflineQueue([]);
    }

    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
  }, []);

  const toggleLang = () => {
    const next = lang === "si" ? "en" : "si";
    setLang(next);
    localStorage.setItem(LANG_KEY, next);
  };

  const refreshLogs = useCallback(async () => {
    try {
      const res = await fetch("/api/shuttle/logs");
      const data = await res.json();
      if (data.success && Array.isArray(data.logs)) {
        setLogs(data.logs);
      }
    } catch {
      // ignore if offline
    }
  }, []);

  // Sync offline queue
  const syncOfflineQueue = useCallback(async () => {
    let currentQueue: any[] = [];
    try {
      currentQueue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]");
    } catch {
      return;
    }
    if (!currentQueue.length || !navigator.onLine) return;

    setSyncing(true);
    const remaining: any[] = [];

    for (const item of currentQueue) {
      try {
        if (item.type === "CREATE") {
          const res = await fetch("/api/shuttle/logs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...item.payload, isOfflineSync: true }),
          });
          if (!res.ok) remaining.push(item);
        } else if (item.type === "STAGE") {
          const res = await fetch(`/api/shuttle/logs/${item.visitId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...item.payload, mode: "STAGE", isOfflineSync: true }),
          });
          if (!res.ok) remaining.push(item);
        }
      } catch {
        remaining.push(item);
      }
    }

    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
    setOfflineQueue(remaining);
    setSyncing(false);
    if (remaining.length === 0) {
      await refreshLogs();
      setBanner({ type: "success", text: t.savedOnline });
    }
  }, [refreshLogs, t.savedOnline]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncOfflineQueue();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    if (navigator.onLine && offlineQueue.length > 0) {
      syncOfflineQueue();
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [offlineQueue.length, syncOfflineQueue]);

  // Enqueue offline item
  const pushOfflineItem = (item: any) => {
    const nextQueue = [...offlineQueue, item];
    setOfflineQueue(nextQueue);
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(nextQueue));
  };

  // Handle Gate IN
  const handleGateIn = async () => {
    setBanner(null);
    const errors: any = {};
    if (!selectedPlantId) errors.plant = true;
    if (!selectedVehicleId) errors.vehicle = true;

    if (errors.plant || errors.vehicle) {
      setFieldErrors(errors);
      setBanner({
        type: "error",
        text: errors.plant ? t.errSelectPlant : t.errSelectVehicle,
      });
      return;
    }
    setFieldErrors({});
    setSubmitting(true);

    const clientEventId = `gate-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const recordedAt = (customInTime || new Date()).toISOString();
    const payload = {
      clientEventId,
      vehicleId: Number(selectedVehicleId),
      locationId: Number(selectedPlantId),
      recordedAt,
      inTime: recordedAt,
      remarks: inRemarks.trim() || undefined,
    };

    try {
      if (!navigator.onLine) throw new Error("OFFLINE");
      const res = await fetch("/api/shuttle/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Error");

      setLogs((prev) => [data.log, ...prev]);
      setSelectedVehicleId("");
      setInRemarks("");
      setCustomInTime(null);
      setBanner({ type: "success", text: t.savedOnline });
    } catch {
      // Offline fallback
      const veh = initialVehicles.find((v) => String(v.id) === selectedVehicleId);
      const plt = initialPlants.find((p) => String(p.id) === selectedPlantId);
      const optimisticLog = {
        id: -Date.now(),
        clientEventId,
        vehicleId: Number(selectedVehicleId),
        locationId: Number(selectedPlantId),
        inTime: recordedAt,
        status: "AT_GATE_IN",
        remarks: inRemarks.trim() || null,
        createdAt: recordedAt,
        vehicle: veh,
        location: plt,
        _offline: true,
      };
      pushOfflineItem({ type: "CREATE", payload });
      setLogs((prev) => [optimisticLog, ...prev]);
      setSelectedVehicleId("");
      setInRemarks("");
      setCustomInTime(null);
      setBanner({ type: "warn", text: t.savedOffline });
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Stage Progression
  const handleStage = async (visit: any, stage: string) => {
    setBanner(null);
    const recordedAt = new Date().toISOString();
    const payload = {
      stage,
      recordedAt,
      nextLocationId: nextPlants[visit.id] ? Number(nextPlants[visit.id]) : undefined,
      remarks: stageRemarks[visit.id]?.trim() || undefined,
    };

    try {
      if (!navigator.onLine || visit.id < 0) throw new Error("OFFLINE");
      const res = await fetch(`/api/shuttle/logs/${visit.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "STAGE", ...payload }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Error");

      setLogs((prev) => prev.map((l) => (l.id === visit.id ? data.log : l)));
      setBanner({ type: "success", text: t.savedOnline });
    } catch {
      if (visit.id > 0) {
        pushOfflineItem({ type: "STAGE", visitId: visit.id, payload });
      }
      setLogs((prev) =>
        prev.map((l) => {
          if (l.id !== visit.id) return l;
          const patch: any = { ...l, _offline: true };
          if (stage === "LOAD_START") { patch.loadStartTime = recordedAt; patch.status = "LOADING"; }
          if (stage === "LOAD_END") { patch.loadEndTime = recordedAt; patch.status = "LOADED"; }
          if (stage === "RELOAD_START") { patch.reloadStartTime = recordedAt; patch.status = "RELOADING"; }
          if (stage === "RELOAD_END") { patch.reloadEndTime = recordedAt; patch.status = "RELOADED"; }
          if (stage === "OUT") { patch.outTime = recordedAt; patch.status = "COMPLETED"; }
          return patch;
        })
      );
      setBanner({ type: "warn", text: t.savedOffline });
    }
  };

  // Open 15-min edit modal
  const openEditModal = (visit: any) => {
    setEditingVisit(visit);
    setEditForm({
      vehicleId: String(visit.vehicleId),
      inTime: visit.inTime ? new Date(visit.inTime) : null,
      loadStartTime: visit.loadStartTime ? new Date(visit.loadStartTime) : null,
      loadEndTime: visit.loadEndTime ? new Date(visit.loadEndTime) : null,
      reloadStartTime: visit.reloadStartTime ? new Date(visit.reloadStartTime) : null,
      reloadEndTime: visit.reloadEndTime ? new Date(visit.reloadEndTime) : null,
      outTime: visit.outTime ? new Date(visit.outTime) : null,
      nextPlantId: visit.nextPlantId ? String(visit.nextPlantId) : "",
      remarks: visit.remarks || "",
    });
    setEditReason("");
    setFieldErrors({});
  };

  const handleSaveEdit = async () => {
    if (!editReason.trim()) {
      setFieldErrors({ reason: true });
      setBanner({ type: "error", text: t.errReasonRequired });
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await fetch(`/api/shuttle/logs/${editingVisit.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "EDIT",
          vehicleId: Number(editForm.vehicleId),
          inTime: editForm.inTime ? editForm.inTime.toISOString() : null,
          loadStartTime: editForm.loadStartTime ? editForm.loadStartTime.toISOString() : null,
          loadEndTime: editForm.loadEndTime ? editForm.loadEndTime.toISOString() : null,
          reloadStartTime: editForm.reloadStartTime ? editForm.reloadStartTime.toISOString() : null,
          reloadEndTime: editForm.reloadEndTime ? editForm.reloadEndTime.toISOString() : null,
          outTime: editForm.outTime ? editForm.outTime.toISOString() : null,
          nextPlantId: editForm.nextPlantId ? Number(editForm.nextPlantId) : null,
          remarks: editForm.remarks,
          reason: editReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setBanner({ type: "error", text: data.message || "Edit failed" });
        return;
      }
      setLogs((prev) => prev.map((l) => (l.id === editingVisit.id ? data.log : l)));
      setEditingVisit(null);
      setBanner({ type: "success", text: t.savedOnline });
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Network error" });
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered active visits & today's logs for selected delivery point
  const plantLogs = useMemo(() => {
    return logs.filter((l) => !selectedPlantId || String(l.locationId ?? l.plantId) === selectedPlantId);
  }, [logs, selectedPlantId]);

  const activeVisits = useMemo(() => {
    return plantLogs.filter((l) => l.status !== "COMPLETED");
  }, [plantLogs]);

  const todayLogs = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    return plantLogs.filter((l) => {
      const d = (l.inTime || l.createdAt || "").slice(0, 10);
      return d === todayStr;
    });
  }, [plantLogs]);

  const activeVehicleIds = new Set(activeVisits.map((v) => String(v.vehicleId)));
  const isAdminUser = user?.roleCode === "SUPER_ADMIN" || user?.roleCode === "ADMIN";

  return (
    <div className="max-w-3xl mx-auto pb-10 space-y-4">
      {/* Top Status & Controls */}
      <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white rounded-2xl p-4 shadow-lg space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-indigo-500/20 rounded-xl border border-indigo-400/30">
              <ShieldCheck className="w-6 h-6 text-indigo-300" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight">{t.title}</h1>
              <p className="text-[11px] text-slate-300">{t.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Toggle */}
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold border border-white/15 active:scale-95 transition-all"
            >
              <Languages className="w-3.5 h-3.5" />
              {lang === "si" ? "සිං | EN" : "EN | සිං"}
            </button>
          </div>
        </div>

        {/* Plant Selector + Online/Offline Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
            <span className="text-[11px] font-bold text-slate-300 whitespace-nowrap">{t.plantLabel}:</span>
            <select
              value={selectedPlantId}
              disabled={isPlantLocked}
              onChange={(e) => {
                setSelectedPlantId(e.target.value);
                setFieldErrors((f) => ({ ...f, plant: false }));
              }}
              className={`w-full text-xs font-bold rounded-xl px-3 py-2 text-slate-900 ${
                fieldErrors.plant
                  ? "bg-red-50 border-2 border-red-500 ring-2 ring-red-400"
                  : "bg-white border border-slate-300"
              }`}
            >
              <option value="">{t.selectPlant}</option>
              {initialPlants.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.code})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                isOnline ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300"
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isOnline ? t.online : t.offline}
            </span>

            {offlineQueue.length > 0 && (
              <button
                type="button"
                onClick={syncOfflineQueue}
                disabled={syncing || !isOnline}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500 text-slate-950 text-[11px] font-extrabold animate-pulse"
              >
                <RefreshCw className={`w-3 h-3 ${syncing ? "animate-spin" : ""}`} />
                {t.pendingSync} ({offlineQueue.length})
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[10px] text-indigo-200/80">
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>{t.pinTip}</span>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-bold flex items-center gap-2 shadow-sm border ${
            banner.type === "error"
              ? "bg-red-50 border-red-400 text-red-800"
              : banner.type === "warn"
              ? "bg-amber-50 border-amber-400 text-amber-900"
              : "bg-emerald-50 border-emerald-400 text-emerald-800"
          }`}
        >
          {banner.type === "error" ? (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* 1. NEW VEHICLE ARRIVAL (GATE IN) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <LogIn className="w-4 h-4 text-emerald-600" />
            {t.newEntryTitle}
          </h2>
          <button
            type="button"
            onClick={() => setShowInPicker(true)}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 bg-indigo-50 px-2.5 py-1.5 rounded-lg hover:bg-indigo-100"
          >
            <Clock className="w-3.5 h-3.5" />
            {customInTime ? fmtTime(customInTime) : t.adjustTime}
          </button>
        </div>

        {/* Shuttle Vehicle Tap Grid */}
        <div>
          <label
            className={`block text-xs font-bold mb-2 ${
              fieldErrors.vehicle ? "text-red-600" : "text-slate-600"
            }`}
          >
            {t.selectVehicle}
          </label>
          <div
            className={`grid grid-cols-3 sm:grid-cols-5 gap-2 p-2 rounded-xl transition-all ${
              fieldErrors.vehicle
                ? "border-2 border-red-500 bg-red-50 ring-2 ring-red-400/40"
                : "border border-slate-100 bg-slate-50/70"
            }`}
          >
            {initialVehicles.map((v) => {
              const isSelected = selectedVehicleId === String(v.id);
              const isInside = activeVehicleIds.has(String(v.id));
              return (
                <button
                  key={v.id}
                  type="button"
                  disabled={isInside}
                  onClick={() => {
                    setSelectedVehicleId(String(v.id));
                    setFieldErrors((f) => ({ ...f, vehicle: false }));
                    setBanner(null);
                  }}
                  className={`py-3 px-2 rounded-xl text-center transition-all active:scale-95 border ${
                    isInside
                      ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-60"
                      : isSelected
                      ? "bg-indigo-600 border-indigo-700 text-white shadow-md ring-2 ring-indigo-300"
                      : "bg-white border-slate-200 text-slate-800 hover:border-indigo-400"
                  }`}
                >
                  <div className="text-xs font-extrabold">{v.vehicleNumber}</div>
                  <div className={`text-[10px] ${isSelected ? "text-indigo-100" : "text-slate-400"}`}>
                    {v.vehicleType}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Remarks + Big Gate IN Button */}
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={inRemarks}
            onChange={(e) => setInRemarks(e.target.value)}
            placeholder={t.remarksPlaceholder}
            className="flex-1 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          <button
            type="button"
            disabled={submitting}
            onClick={handleGateIn}
            className="h-12 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-extrabold text-sm shadow-md flex items-center justify-center gap-2 transition-all"
          >
            <LogIn className="w-4 h-4" />
            {t.gateInBtn}
          </button>
        </div>
      </div>

      {/* 2. ACTIVE VEHICLES INSIDE THIS PLANT */}
      <div className="space-y-2.5">
        <h2 className="text-sm font-extrabold text-slate-800 flex items-center gap-2 px-1">
          <Truck className="w-4 h-4 text-indigo-600" />
          {t.activeTitle} ({activeVisits.length})
        </h2>

        {activeVisits.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
            {t.noActive}
          </div>
        ) : (
          activeVisits.map((visit) => {
            const showReload =
              reloadEnabledIds[visit.id] || Boolean(visit.reloadStartTime || visit.reloadEndTime);
            return (
              <div
                key={visit.id}
                className="bg-white rounded-2xl border-2 border-indigo-100 shadow-sm p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="px-3 py-1 rounded-xl bg-indigo-600 text-white text-sm font-extrabold">
                      {visit.vehicle?.vehicleNumber}
                    </span>
                    <span className="text-xs font-bold text-slate-500">
                      {t.inTime}: <strong className="text-slate-900">{fmtTime(visit.inTime)}</strong>
                    </span>
                  </div>
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                    {visit.status}
                  </span>
                </div>

                {/* Timestamps summary */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                  <div>
                    <span className="text-slate-400 block">{t.loadStartShort}</span>
                    <span className="font-bold text-slate-800">{fmtTime(visit.loadStartTime)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">{t.loadEndShort}</span>
                    <span className="font-bold text-slate-800">{fmtTime(visit.loadEndTime)}</span>
                  </div>
                  {showReload && (
                    <>
                      <div>
                        <span className="text-slate-400 block">{t.reloadStartShort}</span>
                        <span className="font-bold text-slate-800">{fmtTime(visit.reloadStartTime)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">{t.reloadEndShort}</span>
                        <span className="font-bold text-slate-800">{fmtTime(visit.reloadEndTime)}</span>
                      </div>
                    </>
                  )}
                </div>

                {/* One-Tap Stage Buttons */}
                <div className="flex flex-wrap gap-2">
                  {!visit.loadStartTime && (
                    <button
                      type="button"
                      onClick={() => handleStage(visit, "LOAD_START")}
                      className="flex-1 min-w-[160px] h-12 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                    >
                      <Play className="w-4 h-4" />
                      {t.loadStart}
                    </button>
                  )}

                  {visit.loadStartTime && !visit.loadEndTime && (
                    <button
                      type="button"
                      onClick={() => handleStage(visit, "LOAD_END")}
                      className="flex-1 min-w-[160px] h-12 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                    >
                      <Square className="w-4 h-4" />
                      {t.loadEnd}
                    </button>
                  )}

                  {visit.loadEndTime && !showReload && (
                    <button
                      type="button"
                      onClick={() =>
                        setReloadEnabledIds((prev) => ({ ...prev, [visit.id]: true }))
                      }
                      className="h-12 px-4 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {t.addReload}
                    </button>
                  )}

                  {showReload && !visit.reloadStartTime && (
                    <button
                      type="button"
                      onClick={() => handleStage(visit, "RELOAD_START")}
                      className="flex-1 min-w-[150px] h-12 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                    >
                      <Play className="w-4 h-4" />
                      {t.reloadStart}
                    </button>
                  )}

                  {showReload && visit.reloadStartTime && !visit.reloadEndTime && (
                    <button
                      type="button"
                      onClick={() => handleStage(visit, "RELOAD_END")}
                      className="flex-1 min-w-[150px] h-12 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                    >
                      <Square className="w-4 h-4" />
                      {t.reloadEnd}
                    </button>
                  )}
                </div>

                {/* Gate OUT Controls */}
                <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
                  <select
                    value={nextPlants[visit.id] || ""}
                    onChange={(e) =>
                      setNextPlants((prev) => ({ ...prev, [visit.id]: e.target.value }))
                    }
                    className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                  >
                    <option value="">{t.nextPlant}</option>
                    {initialPlants
                      .filter((p) => String(p.id) !== String(visit.locationId ?? visit.plantId))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          → {p.name}
                        </option>
                      ))}
                  </select>

                  <input
                    type="text"
                    value={stageRemarks[visit.id] ?? visit.remarks ?? ""}
                    onChange={(e) =>
                      setStageRemarks((prev) => ({ ...prev, [visit.id]: e.target.value }))
                    }
                    placeholder={t.remarksPlaceholder}
                    className="flex-1 text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                  />

                  <button
                    type="button"
                    onClick={() => handleStage(visit, "OUT")}
                    className="h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                  >
                    <LogOut className="w-4 h-4" />
                    {t.gateOut}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 3. TODAY'S COMPLETED & RECENT ENTRIES (15-min Edit) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <h2 className="text-sm font-extrabold text-slate-800">
          {t.recentTitle} ({todayLogs.length})
        </h2>
        <div className="divide-y divide-slate-100">
          {todayLogs.map((log) => {
            const elapsedMins = Math.floor(
              (Date.now() - new Date(log.createdAt).getTime()) / 60000
            );
            const minsLeft = Math.max(0, 15 - elapsedMins);
            const canEdit = log.id > 0 && (isAdminUser || minsLeft > 0);
            return (
              <div key={log.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-xs text-slate-900">
                      {log.vehicle?.vehicleNumber}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {log.status}
                    </span>
                    {log._offline && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        Offline
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    IN: {fmtTime(log.inTime)} | Load: {fmtTime(log.loadStartTime)}–{fmtTime(log.loadEndTime)}
                    {log.reloadStartTime ? ` | Reload: ${fmtTime(log.reloadStartTime)}–${fmtTime(log.reloadEndTime)}` : ""}
                    {log.outTime ? ` | OUT: ${fmtTime(log.outTime)}` : ""}
                  </div>
                  {log.remarks && (
                    <div className="text-[11px] text-indigo-700 mt-0.5">Note: {log.remarks}</div>
                  )}
                </div>

                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => openEditModal(log)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-xs font-bold border border-slate-200"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {t.editBtn} {!isAdminUser ? `(${minsLeft} ${t.minsLeft})` : ""}
                  </button>
                ) : (
                  <span className="text-[10px] font-semibold text-slate-400">{t.locked15m}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Large Date/Time Picker Modal for Gate IN */}
      {showInPicker && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <LargeDateTimePicker
            value={customInTime}
            lang={lang}
            onChange={(d) => setCustomInTime(d)}
            onClose={() => setShowInPicker(false)}
          />
        </div>
      )}

      {/* 15-Minute Edit Modal */}
      {editingVisit && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-extrabold text-slate-900">
              {t.editModalTitle} — {editingVisit.vehicle?.vehicleNumber}
            </h3>

            <div className="space-y-2.5">
              {(
                [
                  ["inTime", t.inTime],
                  ["loadStartTime", t.loadStartShort],
                  ["loadEndTime", t.loadEndShort],
                  ["reloadStartTime", t.reloadStartShort],
                  ["reloadEndTime", t.reloadEndShort],
                  ["outTime", t.outTime],
                ] as const
              ).map(([field, lbl]) => (
                <div key={field} className="flex items-center justify-between bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                  <span className="text-xs font-bold text-slate-700">{lbl}</span>
                  <button
                    type="button"
                    onClick={() => setActivePickerField(field)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-indigo-200 text-xs font-extrabold text-indigo-700 hover:bg-indigo-50"
                  >
                    {editForm[field] ? fmtTime(editForm[field]) : "--:--"}
                  </button>
                </div>
              ))}

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {t.remarksPlaceholder}
                </label>
                <input
                  type="text"
                  value={editForm.remarks || ""}
                  onChange={(e) => setEditForm((f: any) => ({ ...f, remarks: e.target.value }))}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                />
              </div>

              <div>
                <label
                  className={`block text-xs font-bold mb-1 ${
                    fieldErrors.reason ? "text-red-600" : "text-slate-700"
                  }`}
                >
                  {t.reasonLabel}
                </label>
                <textarea
                  rows={2}
                  value={editReason}
                  onChange={(e) => {
                    setEditReason(e.target.value);
                    setFieldErrors((f) => ({ ...f, reason: false }));
                  }}
                  placeholder={t.reasonPlaceholder}
                  className={`w-full text-xs rounded-xl px-3 py-2.5 focus:outline-none ${
                    fieldErrors.reason
                      ? "bg-red-50 border-2 border-red-500 ring-2 ring-red-400/40"
                      : "bg-slate-50 border border-slate-300"
                  }`}
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingVisit(null)}
                className="flex-1 h-11 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSaveEdit}
                className="flex-1 h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold"
              >
                {t.saveChanges}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Picker for Edit Modal fields */}
      {activePickerField && editingVisit && (
        <div className="fixed inset-0 z-[60] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <LargeDateTimePicker
            value={editForm[activePickerField]}
            lang={lang}
            onChange={(d) =>
              setEditForm((f: any) => ({ ...f, [activePickerField]: d }))
            }
            onClose={() => setActivePickerField(null)}
          />
        </div>
      )}
    </div>
  );
}
