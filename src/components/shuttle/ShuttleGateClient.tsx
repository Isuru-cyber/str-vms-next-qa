"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import {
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
  ShieldCheck,
  MapPin,
  Lock,
} from "lucide-react";
import { LargeDateTimePicker } from "./LargeDateTimePicker";

interface ShuttleGateClientProps {
  initialVehicles: any[];
  initialPlants: any[];
  initialLogs: any[];
  user: any;
}

const OFFLINE_QUEUE_KEY = "str_vms_shuttle_offline_queue_v1";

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
  const [isOnline, setIsOnline] = useState(true);
  const [logs, setLogs] = useState<any[]>(initialLogs);
  const [offlineQueue, setOfflineQueue] = useState<any[]>([]);
  const [syncing, setSyncing] = useState(false);

  const isAdminUser = user?.roleCode === "SUPER_ADMIN" || user?.roleCode === "ADMIN";
  const isUnassignedGateUser = !isAdminUser && !user?.shuttleLocationId;

  const defaultPlantId = user?.shuttleLocationId
    ? String(user.shuttleLocationId)
    : isAdminUser && initialPlants[0]?.id
    ? String(initialPlants[0].id)
    : "";
  const [selectedPlantId, setSelectedPlantId] = useState<string>(defaultPlantId);
  const isPlantLocked = !isAdminUser && Boolean(user?.shuttleLocationId);

  // Live clock (Asia/Colombo) & elapsed-time ticker
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  // Unified Confirmation Modal state (for IN, LOAD_START, LOAD_END, RELOAD_START, RELOAD_END, OUT, UNDO_STAGE)
  const [confirmAction, setConfirmAction] = useState<{
    type: "IN" | "LOAD_START" | "LOAD_END" | "RELOAD_START" | "RELOAD_END" | "OUT" | "UNDO_STAGE";
    vehicleNumber: string;
    title: string;
    message: string;
    confirmLabel: string;
    accentClass: string;
    borderClass: string;
    visit?: any;
  } | null>(null);

  const requestGateInConfirm = () => {
    setBanner(null);
    const errors: any = {};
    if (!selectedPlantId) errors.plant = true;
    if (!selectedVehicleId) errors.vehicle = true;
    if (errors.plant || errors.vehicle) {
      setFieldErrors(errors);
      setBanner({
        type: "error",
        text: errors.plant ? "කරුණාකර ස්ථානය තෝරන්න!" : "කරුණාකර ලොරි අංකය තෝරන්න!",
      });
      return;
    }
    setFieldErrors({});
    const veh = initialVehicles.find((v) => String(v.id) === selectedVehicleId);
    setConfirmAction({
      type: "IN",
      vehicleNumber: veh?.vehicleNumber || "",
      title: "ඇතුල් වීම (Gate IN)",
      message: "ලොරිය ඇතුල් වීම (Gate IN) තහවුරු කරන්නද?",
      confirmLabel: "ඔව්, ඇතුල් විය",
      accentClass: "bg-emerald-600 hover:bg-emerald-700",
      borderClass: "border-emerald-200",
    });
  };

  const requestStageConfirm = (
    visit: any,
    type: "LOAD_START" | "LOAD_END" | "RELOAD_START" | "RELOAD_END" | "OUT" | "UNDO_STAGE"
  ) => {
    const configMap = {
      LOAD_START: {
        title: "Load / Unload ආරම්භය",
        message: "Load / Unload ආරම්භය තහවුරු කරන්නද?",
        confirmLabel: "ඔව්, ආරම්භ කරන්න",
        accentClass: "bg-blue-600 hover:bg-blue-700",
        borderClass: "border-blue-200",
      },
      LOAD_END: {
        title: "Load / Unload අවසන්",
        message: "Load / Unload අවසන් වීම තහවුරු කරන්නද?",
        confirmLabel: "ඔව්, අවසන් කළා",
        accentClass: "bg-indigo-600 hover:bg-indigo-700",
        borderClass: "border-indigo-200",
      },
      RELOAD_START: {
        title: "Reload ආරම්භය",
        message: "නැවත පැටවීම (Reloading) ආරම්භය තහවුරු කරන්නද?",
        confirmLabel: "ඔව්, ආරම්භ කරන්න",
        accentClass: "bg-amber-500 hover:bg-amber-600",
        borderClass: "border-amber-200",
      },
      RELOAD_END: {
        title: "Reload අවසන්",
        message: "නැවත පැටවීම (Reloading) අවසන් වීම තහවුරු කරන්නද?",
        confirmLabel: "ඔව්, අවසන් කළා",
        accentClass: "bg-orange-600 hover:bg-orange-700",
        borderClass: "border-orange-200",
      },
      OUT: {
        title: "පිටත් වීම (Gate OUT)",
        message: "ලොරිය පිටත් වීම (Gate OUT) තහවුරු කරන්නද?",
        confirmLabel: "ඔව්, පිටත් විය",
        accentClass: "bg-rose-600 hover:bg-rose-700",
        borderClass: "border-rose-200",
      },
      UNDO_STAGE: {
        title: "අවසන් පියවර අවලංගු කිරීම (Undo)",
        message: "අවසන් පියවර අවලංගු කිරීම (Undo) තහවුරු කරන්නද?",
        confirmLabel: "ඔව්, අවලංගු කරන්න",
        accentClass: "bg-slate-700 hover:bg-slate-800",
        borderClass: "border-slate-300",
      },
    } as const;
    const cfg = configMap[type];
    setConfirmAction({
      type,
      vehicleNumber: visit.vehicle?.vehicleNumber || "",
      visit,
      ...cfg,
    });
  };

  // New Gate IN state
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>("");
  const [customInTime, setCustomInTime] = useState<Date | null>(null);
  const [showInPicker, setShowInPicker] = useState(false);

  // Per-visit UI state
  const [reloadEnabledIds, setReloadEnabledIds] = useState<Record<number, boolean>>({});

  // Validation & feedback
  const [fieldErrors, setFieldErrors] = useState<{ vehicle?: boolean; plant?: boolean; reason?: boolean }>({});
  const [banner, setBanner] = useState<{ type: "error" | "success" | "warn"; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // 15-min Edit Modal state
  const [editingVisit, setEditingVisit] = useState<any | null>(null);
  const [editForm, setEditForm] = useState<any>({});
  const [editReason, setEditReason] = useState<string>("");
  const [activePickerField, setActivePickerField] = useState<string | null>(null);

  useEffect(() => {
    try {
      const q = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]");
      if (Array.isArray(q)) setOfflineQueue(q);
    } catch {
      setOfflineQueue([]);
    }
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
  }, []);

  const refreshLogs = useCallback(async () => {
    try {
      const res = await fetch("/api/shuttle/logs");
      const data = await res.json();
      if (data.success && Array.isArray(data.logs)) {
        setLogs(data.logs);
      }
    } catch {
      // offline
    }
  }, []);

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
      setBanner({ type: "success", text: "සාර්ථකව සටහන් විය ✓" });
    }
  }, [refreshLogs]);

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

  const pushOfflineItem = (item: any) => {
    const nextQueue = [...offlineQueue, item];
    setOfflineQueue(nextQueue);
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(nextQueue));
  };

  const handleGateIn = async () => {
    setBanner(null);
    const errors: any = {};
    if (!selectedPlantId) errors.plant = true;
    if (!selectedVehicleId) errors.vehicle = true;

    if (errors.plant || errors.vehicle) {
      setFieldErrors(errors);
      setBanner({
        type: "error",
        text: errors.plant ? "කරුණාකර ස්ථානය තෝරන්න!" : "කරුණාකර ලොරි අංකය තෝරන්න!",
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
      setCustomInTime(null);
      setBanner({ type: "success", text: "ඇතුල් වීම සටහන් විය ✓" });
    } catch {
      const veh = initialVehicles.find((v) => String(v.id) === selectedVehicleId);
      const plt = initialPlants.find((p) => String(p.id) === selectedPlantId);
      const optimisticLog = {
        id: -Date.now(),
        clientEventId,
        vehicleId: Number(selectedVehicleId),
        locationId: Number(selectedPlantId),
        inTime: recordedAt,
        status: "AT_GATE_IN",
        createdAt: recordedAt,
        vehicle: veh,
        location: plt,
        _offline: true,
      };
      pushOfflineItem({ type: "CREATE", payload });
      setLogs((prev) => [optimisticLog, ...prev]);
      setSelectedVehicleId("");
      setCustomInTime(null);
      setBanner({ type: "warn", text: "Offline ලෙස Save විය — Data on වූ විගස Sync වේ!" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStage = async (visit: any, stage: string) => {
    setBanner(null);
    const recordedAt = new Date().toISOString();
    const payload = {
      stage,
      recordedAt,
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
      setBanner({ type: "success", text: "සාර්ථකව සටහන් විය ✓" });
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
      setBanner({ type: "warn", text: "Offline ලෙස Save විය — Data on වූ විගස Sync වේ!" });
    }
  };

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
    });
    setEditReason("");
    setFieldErrors({});
  };

  const handleSaveEdit = async () => {
    if (!editReason.trim()) {
      setFieldErrors({ reason: true });
      setBanner({ type: "error", text: "වෙනස් කිරීමට හේතුව ලියන්න!" });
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
          reason: editReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setBanner({ type: "error", text: data.message || "දෝෂයකි" });
        return;
      }
      setLogs((prev) => prev.map((l) => (l.id === editingVisit.id ? data.log : l)));
      setEditingVisit(null);
      setBanner({ type: "success", text: "නිවැරදි කිරීම සුරකින ලදී ✓" });
    } catch {
      setBanner({ type: "error", text: "Network දෝෂයකි" });
    } finally {
      setSubmitting(false);
    }
  };

  const plantLogs = useMemo(() => {
    return logs.filter((l) => !selectedPlantId || String(l.locationId ?? l.plantId) === selectedPlantId);
  }, [logs, selectedPlantId]);

  const activeVisits = useMemo(() => {
    return plantLogs.filter((l) => l.status !== "COMPLETED");
  }, [plantLogs]);

  const todayLogs = useMemo(() => {
    const toColomboDate = (val: Date | string) => {
      const dt = typeof val === "string" ? new Date(val) : val;
      if (isNaN(dt.getTime())) return "";
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Colombo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(dt);
    };
    const todayStr = toColomboDate(new Date());
    return plantLogs.filter((l) => {
      const raw = l.inTime || l.createdAt;
      return raw ? toColomboDate(raw) === todayStr : false;
    });
  }, [plantLogs]);

  const activeVehicleIds = new Set(activeVisits.map((v) => String(v.vehicleId)));
  const selectedPlantObj = initialPlants.find((p) => String(p.id) === selectedPlantId);
  const liveClockStr = new Date(nowTick).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Colombo",
  });

  if (isUnassignedGateUser) {
    return (
      <div className="max-w-md mx-auto mt-10 bg-white rounded-2xl border-2 border-amber-200 shadow-sm p-6 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-base font-extrabold text-slate-900">
          Security Gate ස්ථානයක් වෙන් කර නැත
        </h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          ඔබගේ ගිණුමට නිශ්චිත Shuttle Gate Point එකක් පවරා නොමැත. කරුණාකර System Admin වෙත දැනුම් දී ඔබගේ ගිණුමට අදාළ Gate Point එක ලබා ගන්න.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto pb-12 space-y-4">
      {/* Top Gate Bar */}
      <div className="bg-slate-900 text-white rounded-2xl p-3.5 shadow-md space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          {isPlantLocked ? (
            <div className="flex-1 flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-sm font-extrabold text-white truncate">
                {selectedPlantObj?.name || "Assigned Gate"}
              </span>
              <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 shrink-0">
                LOCKED
              </span>
            </div>
          ) : (
            <div className="flex-1 flex items-center gap-2 min-w-0">
              <MapPin className="w-4 h-4 text-indigo-400 shrink-0" />
              <select
                value={selectedPlantId}
                onChange={(e) => {
                  setSelectedPlantId(e.target.value);
                  setFieldErrors((f) => ({ ...f, plant: false }));
                }}
                className={`flex-1 text-sm font-extrabold rounded-xl px-3 py-2 text-slate-900 ${
                  fieldErrors.plant ? "bg-red-50 border-2 border-red-500" : "bg-white"
                }`}
              >
                <option value="">-- ස්ථානය තෝරන්න --</option>
                {initialPlants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold ${
                isOnline ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300"
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isOnline ? "Online" : "Offline"}
            </span>

            {offlineQueue.length > 0 && (
              <button
                type="button"
                onClick={syncOfflineQueue}
                disabled={syncing || !isOnline}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
                {offlineQueue.length}
              </button>
            )}
          </div>
        </div>

        {/* Live Status Strip */}
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 px-1 pt-1 border-t border-slate-800">
          <div className="flex items-center gap-3">
            <span>ඇතුළේ: <strong className="text-white">{activeVisits.length}</strong></span>
            <span>අද සටහන්: <strong className="text-emerald-300">{todayLogs.length}</strong></span>
          </div>
          <span className="inline-flex items-center gap-1 font-bold text-indigo-300 tabular-nums">
            <Clock className="w-3.5 h-3.5" />
            {liveClockStr}
          </span>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`rounded-2xl px-4 py-3.5 text-sm font-extrabold flex items-center gap-2.5 border-2 ${
            banner.type === "error"
              ? "bg-red-50 border-red-500 text-red-800"
              : banner.type === "warn"
              ? "bg-amber-50 border-amber-500 text-amber-900"
              : "bg-emerald-50 border-emerald-500 text-emerald-800"
          }`}
        >
          {banner.type === "error" ? (
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* 1. GATE IN — Big Lorry Buttons */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-base font-extrabold text-slate-900">ලොරිය තෝරන්න</span>
          <button
            type="button"
            onClick={() => setShowInPicker(true)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 px-3 py-2 rounded-xl"
          >
            <Clock className="w-4 h-4" />
            {customInTime ? fmtTime(customInTime) : "වෙලාව"}
          </button>
        </div>

        <div
          className={`grid grid-cols-3 gap-2.5 p-2 rounded-2xl ${
            fieldErrors.vehicle
              ? "border-2 border-red-500 bg-red-50"
              : "bg-slate-50"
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
                className={`h-14 rounded-xl text-sm font-extrabold transition-all active:scale-95 border-2 ${
                  isInside
                    ? "bg-slate-100 border-slate-200 text-slate-400 opacity-50"
                    : isSelected
                    ? "bg-indigo-600 border-indigo-700 text-white shadow-md"
                    : "bg-white border-slate-200 text-slate-900"
                }`}
              >
                {v.vehicleNumber}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={submitting}
          onClick={requestGateInConfirm}
          className="w-full h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-extrabold text-base shadow-md flex items-center justify-center gap-2"
        >
          <LogIn className="w-5 h-5" />
          ඇතුල් විය (IN)
        </button>
      </div>

      {/* 2. CURRENTLY INSIDE PLANT */}
      {activeVisits.length > 0 && (
        <div className="space-y-3">
          <div className="text-sm font-extrabold text-slate-700 px-1">
            ඇතුළේ ඇති වාහන ({activeVisits.length})
          </div>

          {activeVisits.map((visit) => {
            const showReload =
              reloadEnabledIds[visit.id] || Boolean(visit.reloadStartTime || visit.reloadEndTime);
            const elapsedInsideMins = visit.inTime
              ? Math.max(0, Math.round((nowTick - new Date(visit.inTime).getTime()) / 60000))
              : 0;
            const canMarkOut =
              Boolean(visit.loadEndTime) &&
              (!showReload || Boolean(visit.reloadEndTime));

            const stepIndex = !visit.loadStartTime
              ? 1
              : !visit.loadEndTime
              ? 2
              : showReload && !visit.reloadEndTime
              ? 3
              : 4;

            return (
              <div
                key={visit.id}
                className="bg-white rounded-2xl border-2 border-indigo-200 shadow-sm p-4 space-y-3"
              >
                {/* Header: Vehicle Plate + Elapsed Timer */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-base font-extrabold tracking-tight">
                      {visit.vehicle?.vehicleNumber}
                    </span>
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 tabular-nums">
                      {elapsedInsideMins < 60
                        ? `${elapsedInsideMins}m inside`
                        : `${Math.floor(elapsedInsideMins / 60)}h ${elapsedInsideMins % 60}m`}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-slate-600 tabular-nums">
                    IN: <strong className="text-slate-900">{fmtTime(visit.inTime)}</strong>
                  </span>
                </div>

                {/* Step Progress Indicator */}
                <div className="grid grid-cols-4 gap-1.5 text-[10px] font-bold text-center">
                  <div className="py-1 rounded-lg bg-emerald-100 text-emerald-800">
                    1. IN ✓
                  </div>
                  <div
                    className={`py-1 rounded-lg ${
                      visit.loadStartTime
                        ? "bg-emerald-100 text-emerald-800"
                        : stepIndex === 1
                        ? "bg-blue-100 text-blue-800 ring-1 ring-blue-300"
                        : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    2. Load {visit.loadStartTime ? "✓" : ""}
                  </div>
                  <div
                    className={`py-1 rounded-lg ${
                      visit.loadEndTime
                        ? "bg-emerald-100 text-emerald-800"
                        : stepIndex === 2
                        ? "bg-indigo-100 text-indigo-800 ring-1 ring-indigo-300"
                        : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    3. අවසන් {visit.loadEndTime ? "✓" : ""}
                  </div>
                  <div
                    className={`py-1 rounded-lg ${
                      canMarkOut
                        ? "bg-rose-100 text-rose-800 ring-1 ring-rose-300"
                        : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    4. OUT
                  </div>
                </div>

                {/* Recorded Timestamps Strip */}
                {(visit.loadStartTime || visit.loadEndTime || visit.reloadStartTime) && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600 bg-slate-50 rounded-xl px-3 py-2 border border-slate-100 tabular-nums">
                    {visit.loadStartTime && (
                      <span>
                        Load: <strong className="text-slate-900">{fmtTime(visit.loadStartTime)}</strong>
                        {visit.loadEndTime ? ` – ${fmtTime(visit.loadEndTime)}` : " (ක්‍රියාත්මකයි...)"}
                      </span>
                    )}
                    {visit.reloadStartTime && (
                      <span className="text-amber-800">
                        · Reload: <strong>{fmtTime(visit.reloadStartTime)}</strong>
                        {visit.reloadEndTime ? ` – ${fmtTime(visit.reloadEndTime)}` : " (ක්‍රියාත්මකයි...)"}
                      </span>
                    )}
                  </div>
                )}

                {/* Strict Step-by-Step Action Buttons */}
                <div className="space-y-2.5 pt-1">
                  {/* Step 2: After IN -> ONLY Load / Unload Start */}
                  {!visit.loadStartTime && (
                    <button
                      type="button"
                      onClick={() => requestStageConfirm(visit, "LOAD_START")}
                      className="w-full h-14 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-sm active:scale-95 transition-all"
                    >
                      <Play className="w-5 h-5" />
                      Load / Unload ආරම්භය
                    </button>
                  )}

                  {/* Step 3: After Load Start -> ONLY Load / Unload End */}
                  {visit.loadStartTime && !visit.loadEndTime && (
                    <button
                      type="button"
                      onClick={() => requestStageConfirm(visit, "LOAD_END")}
                      className="w-full h-14 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-sm active:scale-95 transition-all"
                    >
                      <Square className="w-5 h-5" />
                      Load / Unload අවසන්
                    </button>
                  )}

                  {/* Step 4b: Reloading flow (if officer clicked + Reloading) */}
                  {visit.loadEndTime && showReload && !visit.reloadStartTime && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => requestStageConfirm(visit, "RELOAD_START")}
                        className="w-full h-14 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-sm active:scale-95 transition-all"
                      >
                        <Play className="w-5 h-5" />
                        Reload ආරම්භය
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setReloadEnabledIds((prev) => ({ ...prev, [visit.id]: false }))
                        }
                        className="w-full h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold"
                      >
                        Reload අවලංගු කරන්න
                      </button>
                    </div>
                  )}

                  {visit.loadEndTime && showReload && visit.reloadStartTime && !visit.reloadEndTime && (
                    <button
                      type="button"
                      onClick={() => requestStageConfirm(visit, "RELOAD_END")}
                      className="w-full h-14 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-sm active:scale-95 transition-all"
                    >
                      <Square className="w-5 h-5" />
                      Reload අවසන්
                    </button>
                  )}

                  {/* Step 4: After Load End (and Reload End if started) -> Show OUT + Optional Reloading */}
                  {canMarkOut && (
                    <div className="space-y-2.5 pt-1 border-t border-slate-100">
                      {!showReload && (
                        <button
                          type="button"
                          onClick={() =>
                            setReloadEnabledIds((prev) => ({ ...prev, [visit.id]: true }))
                          }
                          className="w-full h-12 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-extrabold text-sm flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                        >
                          <RotateCcw className="w-4 h-4" />
                          + නැවත පැටවීම (Reloading)
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => requestStageConfirm(visit, "OUT")}
                        className="w-full h-14 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-md active:scale-95 transition-all"
                      >
                        <LogOut className="w-5 h-5" />
                        පිටත් විය (OUT)
                      </button>
                    </div>
                  )}

                  {/* Quick Undo Last Stage */}
                  {visit.id > 0 && visit.loadStartTime && (
                    <button
                      type="button"
                      onClick={() => requestStageConfirm(visit, "UNDO_STAGE")}
                      className="w-full h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      අවසන් පියවර අවලංගු කරන්න (Undo)
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. TODAY'S ENTRIES (15-min Edit) */}
      {todayLogs.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
          <div className="text-sm font-extrabold text-slate-700">අද සටහන් ({todayLogs.length})</div>
          <div className="divide-y divide-slate-100">
            {todayLogs.map((log) => {
              const elapsedMins = Math.floor(
                (Date.now() - new Date(log.createdAt).getTime()) / 60000
              );
              const minsLeft = Math.max(0, 15 - elapsedMins);
              const canEdit = log.id > 0 && (isAdminUser || minsLeft > 0);
              return (
                <div key={log.id} className="py-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-slate-900">
                      {log.vehicle?.vehicleNumber}
                    </div>
                    <div className="text-xs text-slate-500">
                      IN: {fmtTime(log.inTime)} {log.outTime ? `| OUT: ${fmtTime(log.outTime)}` : ""}
                    </div>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEditModal(log)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-extrabold border border-slate-200"
                    >
                      <Edit3 className="w-4 h-4" />
                      වෙනස් කරන්න
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Unified Step Confirmation Modal */}
      {confirmAction && (
        <div className="fixed inset-0 !mt-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className={`bg-white rounded-2xl shadow-2xl border-2 ${confirmAction.borderClass} max-w-sm w-full p-5 space-y-4 text-center`}>
            <div className="inline-flex items-center justify-center px-3.5 py-1 rounded-xl bg-slate-900 text-white text-base font-extrabold tracking-tight">
              {confirmAction.vehicleNumber}
            </div>
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {confirmAction.title}
              </div>
              <p className="text-sm font-extrabold text-slate-800">
                {confirmAction.message}
              </p>
              <div className="text-xs font-semibold text-slate-500 tabular-nums pt-0.5">
                වේලාව: {confirmAction.type === "IN" && customInTime ? fmtTime(customInTime) : liveClockStr}
              </div>
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="flex-1 h-12 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-bold text-slate-700 cursor-pointer"
              >
                නැත
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={async () => {
                  const action = confirmAction;
                  setConfirmAction(null);
                  if (action.type === "IN") {
                    await handleGateIn();
                  } else if (action.type === "UNDO_STAGE" && action.visit) {
                    const res = await fetch(`/api/shuttle/logs/${action.visit.id}`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ mode: "UNDO_STAGE" }),
                    });
                    const data = await res.json();
                    if (data.success) {
                      setLogs((prev) => prev.map((l) => (l.id === action.visit.id ? data.log : l)));
                      if (!data.log.reloadStartTime) {
                        setReloadEnabledIds((prev) => ({ ...prev, [action.visit.id]: false }));
                      }
                      setBanner({ type: "warn", text: "අවසන් පියවර අවලංගු කරන ලදී" });
                    }
                  } else if (action.visit) {
                    await handleStage(action.visit, action.type);
                  }
                }}
                className={`flex-1 h-12 rounded-xl ${confirmAction.accentClass} text-white text-sm font-extrabold shadow-md cursor-pointer`}
              >
                {confirmAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {showInPicker && (
        <div className="fixed inset-0 !mt-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <LargeDateTimePicker
            value={customInTime}
            lang="si"
            onChange={(d) => setCustomInTime(d)}
            onClose={() => setShowInPicker(false)}
          />
        </div>
      )}

      {/* 15-Minute Edit Modal */}
      {editingVisit && (
        <div className="fixed inset-0 !mt-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-extrabold text-slate-900">
              වෙලාව නිවැරදි කිරීම — {editingVisit.vehicle?.vehicleNumber}
            </h3>

            <div className="space-y-2.5">
              {(
                [
                  ["inTime", "ඇතුල් වූ වෙලාව (IN)"],
                  ["loadStartTime", "Load ආරම්භය"],
                  ["loadEndTime", "Load අවසන්"],
                  ["reloadStartTime", "Reload ආරම්භය"],
                  ["reloadEndTime", "Reload අවසන්"],
                  ["outTime", "පිටත් වූ වෙලාව (OUT)"],
                ] as const
              ).map(([field, lbl]) => (
                <div key={field} className="flex items-center justify-between bg-slate-50 rounded-xl p-3 border border-slate-200">
                  <span className="text-xs font-bold text-slate-700">{lbl}</span>
                  <button
                    type="button"
                    onClick={() => setActivePickerField(field)}
                    className="px-3.5 py-2 rounded-xl bg-white border border-indigo-300 text-sm font-extrabold text-indigo-700"
                  >
                    {editForm[field] ? fmtTime(editForm[field]) : "--:--"}
                  </button>
                </div>
              ))}

              <div>
                <label
                  className={`block text-xs font-bold mb-1 ${
                    fieldErrors.reason ? "text-red-600" : "text-slate-700"
                  }`}
                >
                  වෙනස් කිරීමට හේතුව *
                </label>
                <textarea
                  rows={2}
                  value={editReason}
                  onChange={(e) => {
                    setEditReason(e.target.value);
                    setFieldErrors((f) => ({ ...f, reason: false }));
                  }}
                  placeholder="හේතුව ලියන්න..."
                  className={`w-full text-sm rounded-xl px-3 py-2.5 focus:outline-none ${
                    fieldErrors.reason
                      ? "bg-red-50 border-2 border-red-500"
                      : "bg-slate-50 border border-slate-300"
                  }`}
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingVisit(null)}
                className="flex-1 h-12 rounded-xl border border-slate-300 text-sm font-bold text-slate-700"
              >
                අවලංගු කරන්න
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSaveEdit}
                className="flex-1 h-12 rounded-xl bg-indigo-600 text-white text-sm font-extrabold"
              >
                සුරකින්න
              </button>
            </div>
          </div>
        </div>
      )}

      {activePickerField && editingVisit && (
        <div className="fixed inset-0 !mt-0 z-[60] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <LargeDateTimePicker
            value={editForm[activePickerField]}
            lang="si"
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
