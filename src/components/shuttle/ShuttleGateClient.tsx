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

  const defaultPlantId = user?.shuttleLocationId
    ? String(user.shuttleLocationId)
    : user?.plantIds && user.plantIds.length > 0
    ? String(user.plantIds[0])
    : initialPlants[0]?.id
    ? String(initialPlants[0].id)
    : "";
  const [selectedPlantId, setSelectedPlantId] = useState<string>(defaultPlantId);
  const isPlantLocked =
    user?.roleCode === "SECURITY_GATE" &&
    (Boolean(user?.shuttleLocationId) || user?.plantIds?.length === 1);

  // OUT Confirmation Modal state
  const [confirmOutVisit, setConfirmOutVisit] = useState<any | null>(null);

  // New Gate IN state
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>("");
  const [customInTime, setCustomInTime] = useState<Date | null>(null);
  const [showInPicker, setShowInPicker] = useState(false);

  // Per-visit UI state
  const [reloadEnabledIds, setReloadEnabledIds] = useState<Record<number, boolean>>({});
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
      nextLocationId: nextPlants[visit.id] ? Number(nextPlants[visit.id]) : undefined,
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
  const isAdminUser = user?.roleCode === "SUPER_ADMIN" || user?.roleCode === "ADMIN";

  return (
    <div className="max-w-xl mx-auto pb-12 space-y-4">
      {/* Simple Top Bar */}
      <div className="bg-slate-900 text-white rounded-2xl p-3.5 shadow-md flex items-center justify-between gap-2">
        <select
          value={selectedPlantId}
          disabled={isPlantLocked}
          onChange={(e) => {
            setSelectedPlantId(e.target.value);
            setFieldErrors((f) => ({ ...f, plant: false }));
          }}
          className={`flex-1 text-sm font-extrabold rounded-xl px-3 py-2.5 text-slate-900 ${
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

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold ${
              isOnline ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300"
            }`}
          >
            {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
            {isOnline ? "Online" : "Offline"}
          </span>

          {offlineQueue.length > 0 && (
            <button
              type="button"
              onClick={syncOfflineQueue}
              disabled={syncing || !isOnline}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
              {offlineQueue.length}
            </button>
          )}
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
          onClick={handleGateIn}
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
            return (
              <div
                key={visit.id}
                className="bg-white rounded-2xl border-2 border-indigo-200 shadow-sm p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-base font-extrabold">
                    {visit.vehicle?.vehicleNumber}
                  </span>
                  <span className="text-sm font-bold text-slate-600">
                    IN: <strong className="text-slate-900">{fmtTime(visit.inTime)}</strong>
                  </span>
                </div>

                {/* Big Next-Step Button */}
                <div className="space-y-2.5">
                  {!visit.loadStartTime && (
                    <button
                      type="button"
                      onClick={() => handleStage(visit, "LOAD_START")}
                      className="w-full h-14 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-base flex items-center justify-center gap-2 active:scale-95"
                    >
                      <Play className="w-5 h-5" />
                      Load / Unload ආරම්භය
                    </button>
                  )}

                  {visit.loadStartTime && !visit.loadEndTime && (
                    <button
                      type="button"
                      onClick={() => handleStage(visit, "LOAD_END")}
                      className="w-full h-14 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-base flex items-center justify-center gap-2 active:scale-95"
                    >
                      <Square className="w-5 h-5" />
                      Load / Unload අවසන්
                    </button>
                  )}

                  {visit.loadEndTime && !showReload && (
                    <button
                      type="button"
                      onClick={() =>
                        setReloadEnabledIds((prev) => ({ ...prev, [visit.id]: true }))
                      }
                      className="w-full h-12 rounded-xl bg-amber-100 text-amber-900 font-bold text-sm flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-4 h-4" />
                      + නැවත පැටවීම (Reloading)
                    </button>
                  )}

                  {showReload && !visit.reloadStartTime && (
                    <button
                      type="button"
                      onClick={() => handleStage(visit, "RELOAD_START")}
                      className="w-full h-14 rounded-2xl bg-amber-500 text-white font-extrabold text-base flex items-center justify-center gap-2 active:scale-95"
                    >
                      <Play className="w-5 h-5" />
                      Reload ආරම්භය
                    </button>
                  )}

                  {showReload && visit.reloadStartTime && !visit.reloadEndTime && (
                    <button
                      type="button"
                      onClick={() => handleStage(visit, "RELOAD_END")}
                      className="w-full h-14 rounded-2xl bg-orange-600 text-white font-extrabold text-base flex items-center justify-center gap-2 active:scale-95"
                    >
                      <Square className="w-5 h-5" />
                      Reload අවසන්
                    </button>
                  )}
                </div>

                {/* Gate OUT */}
                <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
                  <select
                    value={nextPlants[visit.id] || ""}
                    onChange={(e) =>
                      setNextPlants((prev) => ({ ...prev, [visit.id]: e.target.value }))
                    }
                    className="w-full text-sm font-bold bg-slate-50 border border-slate-300 rounded-xl px-3 py-3"
                  >
                    <option value="">ඊළඟ ස්ථානය (අත්‍යවශ්‍ය නැත)</option>
                    {initialPlants
                      .filter((p) => String(p.id) !== String(visit.locationId ?? visit.plantId))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          → {p.name}
                        </option>
                      ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setConfirmOutVisit(visit)}
                    className="w-full h-14 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-md active:scale-95"
                  >
                    <LogOut className="w-5 h-5" />
                    පිටත් විය (OUT)
                  </button>

                  {visit.id > 0 && visit.loadStartTime && (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch(`/api/shuttle/logs/${visit.id}`, {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ mode: "UNDO_STAGE" }),
                        });
                        const data = await res.json();
                        if (data.success) {
                          setLogs((prev) => prev.map((l) => (l.id === visit.id ? data.log : l)));
                          setBanner({ type: "warn", text: "අවසන් පියවර අවලංගු කරන ලදී" });
                        }
                      }}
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

      {/* Large Date/Time Picker Modal */}
      {confirmOutVisit && (
        <div className="fixed inset-0 !mt-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border-2 border-rose-200 max-w-sm w-full p-5 space-y-4 text-center">
            <div className="text-lg font-extrabold text-slate-900">
              {confirmOutVisit.vehicle?.vehicleNumber}
            </div>
            <p className="text-sm font-bold text-slate-700">
              ලොරිය පිටත් වීම (Gate OUT) තහවුරු කරන්නද?
            </p>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOutVisit(null)}
                className="flex-1 h-12 rounded-xl border border-slate-300 text-sm font-bold text-slate-700"
              >
                නැත
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmOutVisit;
                  setConfirmOutVisit(null);
                  handleStage(target, "OUT");
                }}
                className="flex-1 h-12 rounded-xl bg-rose-600 text-white text-sm font-extrabold shadow-md"
              >
                ඔව්, පිටත් විය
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
