"use client";

import React, { useMemo, useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import {
  Truck,
  Clock,
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  History,
  BarChart3,
  Activity,
  Table2,
  ShieldCheck,
  RefreshCw,
  X,
  ArrowRight,
} from "lucide-react";
import { TablePagination, usePagination } from "@/components/ui/TablePagination";
import { DualExcelExportButton, downloadExcelSheet } from "@/components/ui/DualExcelExportButton";

interface ShuttleMonitorClientProps {
  initialVehicles: any[];
  initialPlants: any[];
  initialLogs: any[];
  initialTotalCount?: number;
  initialAllCount?: number;
  serverPaginated?: boolean;
  initialSlas?: any[];
  canCaptureGate: boolean;
  defaultTab?: "monitor" | "sheet" | "analytics";
}

const TRANSIT_DELAY_THRESHOLD_MIN = 45;
const BAY_DELAY_THRESHOLD_MIN = 60;

function diffMins(a?: string | Date | null, b?: string | Date | null): number | null {
  if (!a || !b) return null;
  const da = new Date(a).getTime();
  const db = new Date(b).getTime();
  if (isNaN(da) || isNaN(db)) return null;
  return Math.max(0, Math.round((db - da) / 60000));
}

function fmtTime(val?: string | Date | null) {
  if (!val) return "-";
  const d = new Date(val);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function fmtDate(val?: string | Date | null) {
  if (!val) return "-";
  const d = new Date(val);
  if (isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function fmtDuration(mins: number | null) {
  if (mins === null) return "-";
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
}

export function ShuttleMonitorClient({
  initialVehicles,
  initialPlants,
  initialLogs,
  initialTotalCount,
  initialAllCount,
  serverPaginated = false,
  initialSlas = [],
  canCaptureGate,
  defaultTab = "monitor",
}: ShuttleMonitorClientProps) {
  const [logs, setLogs] = useState<any[]>(initialLogs);
  const [activeTab, setActiveTab] = useState<"monitor" | "sheet" | "analytics">(defaultTab);
  const [refreshing, setRefreshing] = useState(false);

  // Server-side pagination state (used when serverPaginated=true on /shuttle/records)
  const [serverPage, setServerPage] = useState(1);
  const [serverPageSize, setServerPageSize] = useState(50);
  const [serverTotalCount, setServerTotalCount] = useState(initialTotalCount ?? initialLogs.length);
  const [serverAllCount, setServerAllCount] = useState(initialAllCount ?? initialLogs.length);
  const [isExporting, setIsExporting] = useState(false);
  const isFirstRenderRef = useRef(true);

  // Filters for Record Sheet (Default to This Month in Asia/Colombo)
  const [vehicleFilter, setVehicleFilter] = useState<string>("");
  const [plantFilter, setPlantFilter] = useState<string>("");
  const [dateFrom, setDateFrom] = useState<string>(() => {
    const today = fmtDate(new Date());
    return `${today.slice(0, 7)}-01`;
  });
  const [dateTo, setDateTo] = useState<string>(() => fmtDate(new Date()));
  const [delayedOnly, setDelayedOnly] = useState<boolean>(false);

  // Audit Log Drawer
  const [auditVisit, setAuditVisit] = useState<any | null>(null);

  const fetchServerPage = useCallback(
    async (signal?: AbortSignal) => {
      if (!serverPaginated) return;
      setRefreshing(true);
      try {
        const params = new URLSearchParams();
        params.set("paginated", "true");
        params.set("page", String(serverPage));
        params.set("pageSize", String(serverPageSize));
        if (vehicleFilter) params.set("vehicleId", vehicleFilter);
        if (plantFilter) params.set("locationId", plantFilter);
        if (dateFrom) params.set("dateFrom", dateFrom);
        if (dateTo) params.set("dateTo", dateTo);

        const res = await fetch(`/api/shuttle/logs?${params.toString()}`, { signal });
        const data = await res.json();
        if (data.success && Array.isArray(data.logs)) {
          setLogs(data.logs);
          setServerTotalCount(data.totalCount ?? data.logs.length);
          if (typeof data.allCount === "number") setServerAllCount(data.allCount);
        }
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          console.error("Failed to fetch shuttle logs page:", err);
        }
      } finally {
        if (!signal?.aborted) setRefreshing(false);
      }
    },
    [serverPaginated, serverPage, serverPageSize, vehicleFilter, plantFilter, dateFrom, dateTo]
  );

  useEffect(() => {
    if (!serverPaginated || isFirstRenderRef.current) return;
    setServerPage(1);
  }, [serverPaginated, vehicleFilter, plantFilter, dateFrom, dateTo]);

  useEffect(() => {
    if (!serverPaginated) return;
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    const controller = new AbortController();
    fetchServerPage(controller.signal);
    return () => controller.abort();
  }, [serverPaginated, fetchServerPage]);

  const handleRefresh = async () => {
    if (serverPaginated) {
      await fetchServerPage();
      return;
    }
    setRefreshing(true);
    try {
      const res = await fetch("/api/shuttle/logs");
      const data = await res.json();
      if (data.success && Array.isArray(data.logs)) {
        setLogs(data.logs);
      }
    } finally {
      setRefreshing(false);
    }
  };

  // Enrich logs with Bay Time, Load Time, Reload Time, and Transit Time from previous plant
  const enrichedLogs = useMemo(() => {
    // Group by vehicleId sorted chronologically ascending to calculate transit time from prev OUT -> current IN
    const byVehicle: Record<number, any[]> = {};
    for (const l of logs) {
      if (!byVehicle[l.vehicleId]) byVehicle[l.vehicleId] = [];
      byVehicle[l.vehicleId].push(l);
    }

    const slaMap: Record<string, number> = {};
    for (const s of initialSlas) {
      slaMap[`${s.fromLocationId}->${s.toLocationId}`] = s.expectedMins;
    }

    const transitMap: Record<number, { transitMins: number | null; fromPlantName: string | null; fromLocationId: number | null }> = {};

    for (const vId of Object.keys(byVehicle)) {
      const sorted = byVehicle[Number(vId)].sort(
        (a, b) => new Date(a.inTime || a.createdAt).getTime() - new Date(b.inTime || b.createdAt).getTime()
      );
      for (let i = 0; i < sorted.length; i++) {
        const curr = sorted[i];
        const prev = i > 0 ? sorted[i - 1] : null;
        const currLocId = curr.locationId ?? curr.plantId;
        const prevLocId = prev?.locationId ?? prev?.plantId;
        const prevLocObj = prev?.location ?? prev?.plant;
        if (prev && prev.outTime && curr.inTime && prevLocId !== currLocId) {
          const tMins = diffMins(prev.outTime, curr.inTime);
          // Ignore overnight gaps (> 8 hours) so next-day morning start isn't flagged as transit delay
          transitMap[curr.id] = {
            transitMins: tMins !== null && tMins <= 480 ? tMins : null,
            fromPlantName: prevLocObj?.code || prevLocObj?.name || null,
            fromLocationId: prevLocId ?? null,
          };
        } else {
          transitMap[curr.id] = { transitMins: null, fromPlantName: null, fromLocationId: null };
        }
      }
    }

    return logs.map((l) => {
      const bayMins = diffMins(l.inTime, l.outTime);
      const loadMins = diffMins(l.loadStartTime, l.loadEndTime);
      const reloadMins = diffMins(l.reloadStartTime, l.reloadEndTime);
      const transit = transitMap[l.id] || { transitMins: null, fromPlantName: null, fromLocationId: null };
      const locObj = l.location ?? l.plant;
      const nextLocObj = l.nextLocation ?? l.nextPlant;
      const pairKey = transit.fromLocationId && (l.locationId ?? l.plantId) ? `${transit.fromLocationId}->${l.locationId ?? l.plantId}` : "";
      const transitSla = (pairKey && slaMap[pairKey]) ? slaMap[pairKey] : (locObj?.expectedTransitMins ?? TRANSIT_DELAY_THRESHOLD_MIN);
      const baySla = locObj?.maxBayMins ?? BAY_DELAY_THRESHOLD_MIN;
      const isTransitDelayed = transit.transitMins !== null && transit.transitMins > transitSla;
      const isBayDelayed = bayMins !== null && bayMins > baySla;
      return {
        ...l,
        plant: locObj,
        nextPlant: nextLocObj,
        bayMins,
        loadMins,
        reloadMins,
        transitMins: transit.transitMins,
        fromPlantName: transit.fromPlantName,
        isTransitDelayed,
        isBayDelayed,
        isDelayed: isTransitDelayed || isBayDelayed,
      };
    });
  }, [logs]);

  // Live Lorry Board (per shuttle vehicle)
  const liveLorryCards = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    return initialVehicles.map((v) => {
      const vLogs = enrichedLogs
        .filter((l) => l.vehicleId === v.id)
        .sort((a, b) => new Date(b.inTime || b.createdAt).getTime() - new Date(a.inTime || a.createdAt).getTime());

      const latest = vLogs[0] || null;
      const todayCount = vLogs.filter((l) => fmtDate(l.inTime || l.createdAt) === todayStr).length;
      const isInside = latest && latest.status !== "COMPLETED";
      const isInTransit = latest && latest.status === "COMPLETED" && latest.outTime && fmtDate(latest.outTime) === todayStr;

      const elapsedSinceLast = latest
        ? isInside
          ? diffMins(latest.inTime, new Date())
          : latest.outTime
          ? diffMins(latest.outTime, new Date())
          : null
        : null;

      return {
        vehicle: v,
        latest,
        todayCount,
        isInside,
        isInTransit,
        elapsedSinceLast,
      };
    });
  }, [initialVehicles, enrichedLogs]);

  // Filtered Sheet Rows
  const filteredRows = useMemo(() => {
    return enrichedLogs.filter((l) => {
      if (vehicleFilter && String(l.vehicleId) !== vehicleFilter) return false;
      if (plantFilter && String(l.locationId ?? l.plantId) !== plantFilter) return false;
      const dStr = fmtDate(l.inTime || l.createdAt);
      if (dateFrom && dStr < dateFrom) return false;
      if (dateTo && dStr > dateTo) return false;
      if (delayedOnly && !l.isDelayed) return false;
      return true;
    });
  }, [enrichedLogs, vehicleFilter, plantFilter, dateFrom, dateTo, delayedOnly]);

  // Analytics Aggregations
  const lorryStats = useMemo(() => {
    return initialVehicles.map((v) => {
      const rows = filteredRows.filter((r) => r.vehicleId === v.id);
      const bayVals = rows.map((r) => r.bayMins).filter((x): x is number => x !== null);
      const loadVals = rows.map((r) => r.loadMins).filter((x): x is number => x !== null);
      const transitVals = rows.map((r) => r.transitMins).filter((x): x is number => x !== null);
      const avg = (arr: number[]) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null);
      return {
        vehicle: v,
        totalVisits: rows.length,
        avgBay: avg(bayVals),
        avgLoad: avg(loadVals),
        avgTransit: avg(transitVals),
        delayedCount: rows.filter((r) => r.isDelayed).length,
      };
    });
  }, [initialVehicles, filteredRows]);

  const plantStats = useMemo(() => {
    return initialPlants.map((p) => {
      const rows = filteredRows.filter((r) => (r.locationId ?? r.plantId) === p.id);
      const bayVals = rows.map((r) => r.bayMins).filter((x): x is number => x !== null);
      const loadVals = rows.map((r) => r.loadMins).filter((x): x is number => x !== null);
      const avg = (arr: number[]) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null);
      return {
        plant: p,
        totalVisits: rows.length,
        avgBay: avg(bayVals),
        avgLoad: avg(loadVals),
        bayDelays: rows.filter((r) => r.isBayDelayed).length,
      };
    });
  }, [initialPlants, filteredRows]);

  const pagination = usePagination(filteredRows, 50, "shuttle_monitor");

  const handleExportExcel = async (mode: "filtered" | "full" = "filtered") => {
    let source = mode === "full" ? enrichedLogs : filteredRows;
    if (serverPaginated) {
      setIsExporting(true);
      try {
        const params = new URLSearchParams();
        params.set("exportMode", mode);
        if (mode === "filtered") {
          if (vehicleFilter) params.set("vehicleId", vehicleFilter);
          if (plantFilter) params.set("locationId", plantFilter);
          if (dateFrom) params.set("dateFrom", dateFrom);
          if (dateTo) params.set("dateTo", dateTo);
        }
        const res = await fetch(`/api/shuttle/logs?${params.toString()}`);
        const json = await res.json();
        if (json?.success && Array.isArray(json.logs)) {
          source = json.logs.map((l: any) => ({
            ...l,
            bayMins: diffMins(l.inTime, l.outTime),
            loadMins: diffMins(l.loadStartTime, l.loadEndTime),
            reloadMins: diffMins(l.reloadStartTime, l.reloadEndTime),
            transitMins: null,
            fromPlantName: null,
            isTransitDelayed: false,
            isBayDelayed: false,
          }));
        }
      } catch (err) {
        console.error("Shuttle Excel export failed:", err);
      } finally {
        setIsExporting(false);
      }
    }
    const rows = source.map((r) => ({
      Date: fmtDate(r.inTime || r.createdAt),
      Lorry: r.vehicle?.vehicleNumber || "-",
      Plant: r.plant?.name || r.location?.name || "-",
      "From Plant": r.fromPlantName || "-",
      "Transit Time": fmtDuration(r.transitMins),
      "Gate IN": fmtTime(r.inTime),
      "Load Start": fmtTime(r.loadStartTime),
      "Load End": fmtTime(r.loadEndTime),
      "Load Duration": fmtDuration(r.loadMins),
      "Reload Start": fmtTime(r.reloadStartTime),
      "Reload End": fmtTime(r.reloadEndTime),
      "Gate OUT": fmtTime(r.outTime),
      "Bay Time": fmtDuration(r.bayMins),
      Status: r.status,
      "Delay Flag": r.isTransitDelayed ? "TRANSIT DELAY" : r.isBayDelayed ? "BAY DELAY" : "OK",
      Remarks: r.remarks || "",
      "Security Officer": r.securityUser?.name || "-",
      "Edit Count": Math.max(0, (r.auditLogs?.length || 1) - 1),
    }));
    downloadExcelSheet(
      rows,
      "ShuttleLogs",
      `STR_Shuttle_Logs_${mode === "full" ? "FULL" : "FILTERED"}_${fmtDate(new Date())}.xlsx`
    );
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const insideCount = liveLorryCards.filter((c) => c.isInside).length;
  const transitCount = liveLorryCards.filter((c) => c.isInTransit).length;
  const delayedCount = enrichedLogs.filter((l) => l.isDelayed).length;
  const todayVisitsCount = enrichedLogs.filter((l) => fmtDate(l.inTime || l.createdAt) === todayStr).length;

  return (
    <div className="w-full space-y-4 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <div className="min-w-0 flex-1">
          <h1 className="text-base xl:text-lg font-extrabold text-slate-900 truncate">
            Shuttle Operation — Monitor, Record Sheet &amp; Analytics
          </h1>
          <p className="text-xs text-slate-500 truncate">
            Real-time internal shuttle tracking, road transit delay detection, and security audit trail
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh"
            className="h-8 inline-flex items-center gap-1.5 px-2.5 xl:px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${refreshing ? "animate-spin" : ""}`} />
            <span className="hidden xl:inline">Refresh</span>
          </button>
          {canCaptureGate && (
            <Link
              href="/shuttle/gate"
              title="Open Security Gate UI"
              className="h-8 inline-flex items-center gap-1.5 px-2.5 xl:px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-bold text-white shadow-xs whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span className="hidden xl:inline">Open Security Gate UI</span>
              <span className="hidden sm:inline xl:hidden">Gate UI</span>
            </Link>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <span className="text-[11px] font-bold text-slate-400 uppercase">Shuttle Fleet</span>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{initialVehicles.length}</div>
        </div>
        <div className="bg-white rounded-xl border border-blue-200 p-3.5">
          <span className="text-[11px] font-bold text-blue-600 uppercase">Inside Plants</span>
          <div className="text-2xl font-extrabold text-blue-700 mt-1">{insideCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-indigo-200 p-3.5">
          <span className="text-[11px] font-bold text-indigo-600 uppercase">On Road (Transit)</span>
          <div className="text-2xl font-extrabold text-indigo-700 mt-1">{transitCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200 p-3.5">
          <span className="text-[11px] font-bold text-emerald-600 uppercase">Today&apos;s Gate Visits</span>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{todayVisitsCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-rose-200 p-3.5">
          <span className="text-[11px] font-bold text-rose-600 uppercase">Flagged Delays</span>
          <div className="text-2xl font-extrabold text-rose-700 mt-1">{delayedCount}</div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center flex-nowrap overflow-x-auto no-scrollbar gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200 w-fit max-w-full">
        <button
          type="button"
          onClick={() => setActiveTab("monitor")}
          title={`Live Monitor (${initialVehicles.length})`}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
            activeTab === "monitor" ? "bg-indigo-600 text-white shadow-xs" : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Activity className="w-4 h-4 shrink-0" />
          <span className="hidden xl:inline">Live Monitor ({initialVehicles.length})</span>
          <span className="xl:hidden">Monitor ({initialVehicles.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("sheet")}
          title={`Record Sheet (${filteredRows.length})`}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
            activeTab === "sheet" ? "bg-indigo-600 text-white shadow-xs" : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Table2 className="w-4 h-4 shrink-0" />
          <span className="hidden xl:inline">Record Sheet ({filteredRows.length})</span>
          <span className="xl:hidden">Sheet ({filteredRows.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("analytics")}
          title="Analytics"
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
            activeTab === "analytics" ? "bg-indigo-600 text-white shadow-xs" : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          Analytics & Efficiency
        </button>
      </div>

      {/* TAB 1: LIVE MONITOR */}
      {activeTab === "monitor" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {liveLorryCards.map(({ vehicle, latest, todayCount, isInside, isInTransit, elapsedSinceLast }) => {
            const transitTooLong = isInTransit && elapsedSinceLast !== null && elapsedSinceLast > TRANSIT_DELAY_THRESHOLD_MIN;
            const bayTooLong = isInside && elapsedSinceLast !== null && elapsedSinceLast > BAY_DELAY_THRESHOLD_MIN;
            const isWarning = transitTooLong || bayTooLong;

            return (
              <div
                key={vehicle.id}
                className={`rounded-2xl border p-4 bg-white shadow-xs space-y-2.5 ${
                  isWarning
                    ? "border-rose-400 ring-2 ring-rose-200"
                    : isInside
                    ? "border-blue-300"
                    : isInTransit
                    ? "border-indigo-300"
                    : "border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-slate-100">
                      <Truck className="w-4 h-4 text-slate-700" />
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-slate-900">{vehicle.vehicleNumber}</div>
                      <div className="text-[11px] text-slate-500">{vehicle.vehicleType}</div>
                    </div>
                  </div>
                  <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                    Today: {todayCount} visits
                  </span>
                </div>

                {latest ? (
                  <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1 border border-slate-100">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700">
                        {isInside ? (
                          <span className="text-blue-700">Inside {latest.plant?.name}</span>
                        ) : isInTransit ? (
                          <span className="text-indigo-700 flex items-center gap-1">
                            In Transit from {latest.plant?.code}
                            {latest.nextPlant ? (
                              <>
                                <ArrowRight className="w-3 h-3" /> {latest.nextPlant.code}
                              </>
                            ) : null}
                          </span>
                        ) : (
                          <span className="text-slate-600">Last at {latest.plant?.name}</span>
                        )}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                          isWarning
                            ? "bg-rose-100 text-rose-700"
                            : isInside
                            ? "bg-blue-100 text-blue-700"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {latest.status}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 flex items-center justify-between">
                      <span>
                        {isInside
                          ? `IN: ${fmtTime(latest.inTime)}`
                          : `OUT: ${fmtTime(latest.outTime)} (${fmtDate(latest.outTime || latest.inTime)})`}
                      </span>
                      {elapsedSinceLast !== null && (isInside || isInTransit) && (
                        <span className={`font-extrabold ${isWarning ? "text-rose-600" : "text-slate-700"}`}>
                          <Clock className="w-3 h-3 inline mr-1" />
                          {fmtDuration(elapsedSinceLast)} elapsed
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-50 rounded-xl p-3 text-xs text-slate-400 text-center">
                    No shuttle logs recorded yet
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: RECORD & ANALYSIS SHEET */}
      {activeTab === "sheet" && (
        <div
          data-fullscreen-root="true"
          className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col min-h-0 md:h-[calc(100vh-145px)]"
        >
          {/* Filter Bar */}
          <div className="p-2.5 border-b border-slate-200 flex flex-wrap items-center gap-2 bg-slate-50 shrink-0">
            <select
              value={vehicleFilter}
              onChange={(e) => setVehicleFilter(e.target.value)}
              className="h-8 text-xs font-semibold bg-white border border-slate-300 rounded-lg px-2.5"
            >
              <option value="">All Shuttle Lorries</option>
              {initialVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.vehicleNumber}
                </option>
              ))}
            </select>

            <select
              value={plantFilter}
              onChange={(e) => setPlantFilter(e.target.value)}
              className="h-8 text-xs font-semibold bg-white border border-slate-300 rounded-lg px-2.5"
            >
              <option value="">All Gate Points</option>
              {initialPlants.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-8 text-xs font-semibold bg-white border border-slate-300 rounded-lg px-2"
            />
            <span className="text-xs text-slate-400">–</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-8 text-xs font-semibold bg-white border border-slate-300 rounded-lg px-2"
            />

            <label className="h-8 inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={delayedOnly}
                onChange={(e) => setDelayedOnly(e.target.checked)}
              />
              Delayed Only
            </label>

            {refreshing && (
              <span className="text-[11px] font-semibold text-indigo-600 animate-pulse">
                Loading...
              </span>
            )}

            <div className="ml-auto flex items-center gap-2">
              <span className="hidden xl:inline-flex items-center h-8 px-2.5 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-600 tabular-nums">
                Showing {serverPaginated ? serverTotalCount : filteredRows.length} logs
              </span>
              <DualExcelExportButton
                onExportFiltered={() => handleExportExcel("filtered")}
                onExportFull={() => handleExportExcel("full")}
                filteredCount={serverPaginated ? serverTotalCount : filteredRows.length}
                fullCount={serverPaginated ? serverAllCount : enrichedLogs.length}
                label={isExporting ? "Exporting..." : "Export Excel"}
                variant="solid"
              />
            </div>
          </div>

          {/* Table */}
          <div data-table-scroll="true" className="overflow-x-auto overflow-y-auto flex-1 min-h-0">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-200 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10.5px] tracking-wider sticky top-0 z-10 shadow-xs">
                <tr>
                  <th className="py-2.5 px-3 whitespace-nowrap border-r border-slate-300">Date</th>
                  <th className="py-2.5 px-3 whitespace-nowrap border-r border-slate-300">Lorry</th>
                  <th className="py-2.5 px-3 whitespace-nowrap border-r border-slate-300">Gate Point</th>
                  <th className="py-2.5 px-3 whitespace-nowrap border-r border-slate-300 text-center">Status</th>
                  <th className="py-2.5 px-3 whitespace-nowrap border-r border-slate-300">Road Transit</th>
                  <th className="py-2.5 px-3 whitespace-nowrap border-r border-slate-300 text-center">Gate IN</th>
                  <th className="py-2.5 px-3 whitespace-nowrap border-r border-slate-300">Load / Unload</th>
                  <th className="py-2.5 px-3 whitespace-nowrap border-r border-slate-300">Reloading</th>
                  <th className="py-2.5 px-3 whitespace-nowrap border-r border-slate-300 text-center">Gate OUT</th>
                  <th className="py-2.5 px-3 whitespace-nowrap border-r border-slate-300 text-center">Bay Time</th>
                  <th className="py-2.5 px-3 whitespace-nowrap border-r border-slate-300">Officer</th>
                  <th className="py-2.5 px-3 whitespace-nowrap border-r border-slate-300">Remarks</th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-center">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(serverPaginated ? filteredRows : pagination.paginatedItems).length === 0 ? (
                  <tr>
                    <td colSpan={13} className="py-12 text-center text-slate-400">
                      <p className="font-semibold text-slate-600">No shuttle gate logs found for this period.</p>
                      <p className="text-xs text-slate-400 mt-1">Try adjusting the date range, lorry, or gate point filter.</p>
                    </td>
                  </tr>
                ) : (
                  (serverPaginated ? filteredRows : pagination.paginatedItems).map((r) => (
                    <tr
                      key={r.id}
                      className={r.isDelayed ? "bg-rose-50/60 hover:bg-rose-50 transition-colors" : "hover:bg-slate-50/80 transition-colors"}
                    >
                      <td className="py-2 px-3 whitespace-nowrap font-medium text-slate-600 border-r border-slate-100 tabular-nums">
                        {fmtDate(r.inTime || r.createdAt)}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-extrabold text-slate-900 border-r border-slate-100">
                        {r.vehicle?.vehicleNumber}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-semibold text-indigo-700 border-r border-slate-100">
                        {r.plant?.code || r.plant?.name || "-"}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-center border-r border-slate-100">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            r.status === "COMPLETED"
                              ? "bg-emerald-100 text-emerald-800"
                              : r.status === "RELOADING" || r.status === "RELOADED"
                              ? "bg-amber-100 text-amber-800"
                              : r.status === "LOADING" || r.status === "LOADED"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap border-r border-slate-100">
                        {r.transitMins !== null ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold tabular-nums ${
                              r.isTransitDelayed
                                ? "bg-rose-100 text-rose-700"
                                : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {r.fromPlantName} → {fmtDuration(r.transitMins)}
                            {r.isTransitDelayed && <AlertTriangle className="w-3 h-3" />}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-center font-bold text-slate-900 border-r border-slate-100 tabular-nums">
                        {fmtTime(r.inTime)}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap border-r border-slate-100 tabular-nums">
                        {r.loadStartTime ? (
                          <>
                            <span className="font-semibold text-slate-800">
                              {fmtTime(r.loadStartTime)} – {fmtTime(r.loadEndTime)}
                            </span>
                            {r.loadMins !== null && (
                              <span className="ml-1.5 text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                                {fmtDuration(r.loadMins)}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-600 border-r border-slate-100 tabular-nums">
                        {r.reloadStartTime ? (
                          <>
                            <span>
                              {fmtTime(r.reloadStartTime)} – {fmtTime(r.reloadEndTime)}
                            </span>
                            {r.reloadMins !== null && (
                              <span className="ml-1.5 text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                {fmtDuration(r.reloadMins)}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-center font-bold text-slate-900 border-r border-slate-100 tabular-nums">
                        {fmtTime(r.outTime)}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-center border-r border-slate-100 tabular-nums">
                        {r.bayMins !== null ? (
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold ${
                              r.isBayDelayed ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {fmtDuration(r.bayMins)}
                          </span>
                        ) : (
                          <span className="text-blue-600 font-bold">Inside</span>
                        )}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-600 border-r border-slate-100 max-w-[130px] truncate" title={r.securityUser?.name || ""}>
                        {r.securityUser?.name || "-"}
                      </td>
                      <td className="py-2 px-3 max-w-[160px] truncate text-slate-600 border-r border-slate-100" title={r.remarks || ""}>
                        {r.remarks || "-"}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-center">
                        <button
                          type="button"
                          onClick={() => setAuditVisit(r)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 font-bold text-[11px] cursor-pointer transition-colors"
                          title="View Audit Trail"
                        >
                          <History className="w-3.5 h-3.5" />
                          {r.auditLogs?.length || 0}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            currentPage={serverPaginated ? serverPage : pagination.currentPage}
            totalPages={serverPaginated ? Math.max(1, Math.ceil(serverTotalCount / serverPageSize)) : pagination.totalPages}
            totalItems={serverPaginated ? serverTotalCount : pagination.totalItems}
            pageSize={serverPaginated ? serverPageSize : pagination.pageSize}
            onPageChange={serverPaginated ? setServerPage : pagination.setCurrentPage}
            onPageSizeChange={
              serverPaginated
                ? (sz) => {
                    setServerPageSize(sz);
                    setServerPage(1);
                  }
                : pagination.setPageSize
            }
            itemLabel="logs"
          />
        </div>
      )}

      {/* TAB 3: ANALYTICS */}
      {activeTab === "analytics" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Lorry Performance */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">Lorry Efficiency Leaderboard</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-100 text-[10px] uppercase text-slate-600 font-bold">
                  <tr>
                    <th className="p-2">Lorry</th>
                    <th className="p-2">Visits</th>
                    <th className="p-2">Avg Load</th>
                    <th className="p-2">Avg Bay</th>
                    <th className="p-2">Avg Road Transit</th>
                    <th className="p-2">Delays</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lorryStats.map((s) => (
                    <tr key={s.vehicle.id}>
                      <td className="p-2 font-extrabold text-slate-900">{s.vehicle.vehicleNumber}</td>
                      <td className="p-2 font-bold">{s.totalVisits}</td>
                      <td className="p-2">{fmtDuration(s.avgLoad)}</td>
                      <td className="p-2">{fmtDuration(s.avgBay)}</td>
                      <td className="p-2">
                        <span
                          className={`font-bold ${
                            s.avgTransit !== null && s.avgTransit > TRANSIT_DELAY_THRESHOLD_MIN
                              ? "text-rose-600"
                              : "text-emerald-700"
                          }`}
                        >
                          {fmtDuration(s.avgTransit)}
                        </span>
                      </td>
                      <td className="p-2">
                        {s.delayedCount > 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold">
                            {s.delayedCount}
                          </span>
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Plant Bay Performance */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">Plant Loading & Bay Turnaround</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-100 text-[10px] uppercase text-slate-600 font-bold">
                  <tr>
                    <th className="p-2">Plant</th>
                    <th className="p-2">Total Visits</th>
                    <th className="p-2">Avg Load Time</th>
                    <th className="p-2">Avg Bay Time</th>
                    <th className="p-2">Bay Delays (&gt;60m)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {plantStats.map((s) => (
                    <tr key={s.plant.id}>
                      <td className="p-2 font-extrabold text-indigo-700">{s.plant.name}</td>
                      <td className="p-2 font-bold">{s.totalVisits}</td>
                      <td className="p-2">{fmtDuration(s.avgLoad)}</td>
                      <td className="p-2">{fmtDuration(s.avgBay)}</td>
                      <td className="p-2 font-bold text-amber-700">{s.bayDelays}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Audit Log History Modal */}
      {auditVisit && (
        <div className="fixed inset-0 !mt-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full max-h-[80vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Audit History — {auditVisit.vehicle?.vehicleNumber} ({auditVisit.plant?.code})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Every timestamp capture and 15-min edit with mandatory reason
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuditVisit(null)}
                className="p-1.5 rounded-lg hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2.5">
              {(auditVisit.auditLogs || []).map((a: any) => (
                <div key={a.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-indigo-700">
                      {a.action} {a.fieldChanged ? `(${a.fieldChanged})` : ""}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {new Date(a.changedAt).toLocaleString()}
                    </span>
                  </div>
                  {(a.oldValue || a.newValue) && (
                    <div className="text-[11px] text-slate-700">
                      <span className="text-slate-400">Old:</span> {a.oldValue ? fmtTime(a.oldValue) : "-"} →{" "}
                      <span className="text-slate-400">New:</span> <strong>{a.newValue ? fmtTime(a.newValue) : "-"}</strong>
                    </div>
                  )}
                  {a.reason && (
                    <div className="text-[11px] text-slate-800">
                      <strong>Reason:</strong> {a.reason}
                    </div>
                  )}
                  <div className="text-[10px] text-slate-500">
                    By: {a.changedBy?.name || "System"}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
