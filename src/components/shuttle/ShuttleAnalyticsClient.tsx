"use client";

import React, { useMemo, useState } from "react";
import { Sliders, Truck, Clock, TrendingUp, BarChart3, Calendar } from "lucide-react";
import { DualExcelExportButton, downloadExcelSheet } from "@/components/ui/DualExcelExportButton";

interface ShuttleAnalyticsClientProps {
  vehicles: any[];
  locations: any[];
  logs: any[];
}

function diffMins(a?: string | Date | null, b?: string | Date | null): number | null {
  if (!a || !b) return null;
  const da = new Date(a).getTime();
  const db = new Date(b).getTime();
  if (isNaN(da) || isNaN(db)) return null;
  return Math.max(0, Math.round((db - da) / 60000));
}

export function ShuttleAnalyticsClient({
  vehicles,
  locations,
  logs,
}: ShuttleAnalyticsClientProps) {
  const fmtColombo = (d: Date) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(d);

  const [dateFrom, setDateFrom] = useState<string>(() => `${fmtColombo(new Date()).slice(0, 7)}-01`);
  const [dateTo, setDateTo] = useState<string>(() => fmtColombo(new Date()));
  const [selectedLocation, setSelectedLocation] = useState<string>("");

  const filteredLogs = useMemo(() => {
    return logs.filter((l) => {
      if (selectedLocation && String(l.locationId ?? l.plantId) !== selectedLocation) return false;
      const dt = l.inTime || l.createdAt;
      if (dt) {
        const dStr = fmtColombo(new Date(dt));
        if (dateFrom && dStr < dateFrom) return false;
        if (dateTo && dStr > dateTo) return false;
      }
      return true;
    });
  }, [logs, dateFrom, dateTo, selectedLocation]);

  // Compute baseline averages from filtered logs
  const baseline = useMemo(() => {
    const bayVals = filteredLogs
      .map((l) => diffMins(l.inTime, l.outTime))
      .filter((x): x is number => x !== null && x > 0);
    const loadVals = filteredLogs
      .map((l) => diffMins(l.loadStartTime, l.loadEndTime))
      .filter((x): x is number => x !== null && x > 0);

    const avgBay = bayVals.length
      ? Math.round(bayVals.reduce((a, b) => a + b, 0) / bayVals.length)
      : 45;
    const avgLoad = loadVals.length
      ? Math.round(loadVals.reduce((a, b) => a + b, 0) / loadVals.length)
      : 30;

    return { avgBay, avgLoad };
  }, [filteredLogs]);

  // Simulator state
  const [simLorries, setSimLorries] = useState<number>(vehicles.length || 9);
  const [simShiftHours, setSimShiftHours] = useState<number>(10);
  const [simBayMins, setSimBayMins] = useState<number>(baseline.avgBay);
  const [simTransitMins, setSimTransitMins] = useState<number>(30);

  const simResult = useMemo(() => {
    const cycleMins = Math.max(10, simBayMins + simTransitMins);
    const shiftMins = simShiftHours * 60;
    const tripsPerLorry = Number((shiftMins / cycleMins).toFixed(1));
    const totalFleetTrips = Math.floor(tripsPerLorry * simLorries);

    const baselineCycle = Math.max(10, baseline.avgBay + 45);
    const baselineTrips = Math.floor((shiftMins / baselineCycle) * (vehicles.length || 9));
    const gain = totalFleetTrips - baselineTrips;

    return {
      cycleMins,
      tripsPerLorry,
      totalFleetTrips,
      baselineTrips,
      gain,
    };
  }, [simLorries, simShiftHours, simBayMins, simTransitMins, baseline.avgBay, vehicles.length]);

  const lorryBreakdown = useMemo(() => {
    return vehicles.map((v) => {
      const vLogs = filteredLogs.filter((l) => l.vehicleId === v.id);
      const bayVals = vLogs.map((l) => diffMins(l.inTime, l.outTime)).filter((x): x is number => x !== null);
      const avgBay = bayVals.length ? Math.round(bayVals.reduce((a, b) => a + b, 0) / bayVals.length) : null;
      return {
        vehicle: v,
        visits: vLogs.length,
        avgBay,
      };
    });
  }, [vehicles, filteredLogs]);

  const pointBreakdown = useMemo(() => {
    return locations.map((loc) => {
      const pLogs = filteredLogs.filter((l) => (l.locationId ?? l.plantId) === loc.id);
      const bayVals = pLogs.map((l) => diffMins(l.inTime, l.outTime)).filter((x): x is number => x !== null);
      const avgBay = bayVals.length ? Math.round(bayVals.reduce((a, b) => a + b, 0) / bayVals.length) : null;
      return {
        location: loc,
        visits: pLogs.length,
        avgBay,
      };
    });
  }, [locations, filteredLogs]);

  const handleExportAnalytics = (mode: "filtered" | "full") => {
    const srcLogs = mode === "full" ? logs : filteredLogs;
    const rows = vehicles.map((v) => {
      const vLogs = srcLogs.filter((l) => l.vehicleId === v.id);
      const bayVals = vLogs.map((l) => diffMins(l.inTime, l.outTime)).filter((x): x is number => x !== null);
      const avgBay = bayVals.length ? Math.round(bayVals.reduce((a, b) => a + b, 0) / bayVals.length) : 0;
      return {
        "Lorry Number": v.vehicleNumber,
        "Vehicle Type": v.vehicleType || "-",
        "Total Visits": vLogs.length,
        "Avg Bay Time (min)": avgBay,
      };
    });
    downloadExcelSheet(
      rows,
      "ShuttleAnalytics",
      `STR_Shuttle_Analytics_${mode === "full" ? "FULL" : "FILTERED"}_${fmtColombo(new Date())}.xlsx`
    );
  };

  return (
    <div className="w-full space-y-4 pb-8">
      {/* Header + Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-indigo-600" />
            Shuttle Analytics & &quot;What-If&quot; Fleet Simulator
          </h1>
          <p className="text-xs text-slate-500">
            Analyze bay/road bottlenecks and simulate daily shuttle capacity when reducing delays or adding lorries
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="bg-transparent font-semibold text-slate-700 outline-none"
            />
            <span className="text-slate-400">–</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="bg-transparent font-semibold text-slate-700 outline-none"
            />
          </div>
          <select
            value={selectedLocation}
            onChange={(e) => setSelectedLocation(e.target.value)}
            className="h-8 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 text-slate-700"
          >
            <option value="">All Delivery Points</option>
            {locations.map((loc: any) => (
              <option key={loc.id} value={String(loc.id)}>
                {loc.name}
              </option>
            ))}
          </select>
          <DualExcelExportButton
            onExportFiltered={() => handleExportAnalytics("filtered")}
            onExportFull={() => handleExportAnalytics("full")}
            filteredCount={filteredLogs.length}
            fullCount={logs.length}
            label="Export Excel"
          />
        </div>
      </div>

      {/* Interactive Simulator */}
      <div className="bg-gradient-to-br from-indigo-950 to-slate-900 text-white rounded-2xl p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-indigo-300" />
            <h2 className="text-sm font-extrabold">Shuttle Capacity Simulator</h2>
          </div>
          <span className="text-[11px] text-indigo-200 bg-white/10 px-2.5 py-1 rounded-full">
            Live Baseline Avg Bay: {baseline.avgBay}m
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white/10 rounded-xl p-3 space-y-2">
            <div className="flex justify-between text-xs font-bold">
              <span>Active Lorries</span>
              <span className="text-indigo-300">{simLorries}</span>
            </div>
            <input
              type="range"
              min={1}
              max={20}
              value={simLorries}
              onChange={(e) => setSimLorries(Number(e.target.value))}
              className="w-full accent-indigo-400"
            />
          </div>

          <div className="bg-white/10 rounded-xl p-3 space-y-2">
            <div className="flex justify-between text-xs font-bold">
              <span>Shift Hours / Day</span>
              <span className="text-indigo-300">{simShiftHours} hrs</span>
            </div>
            <input
              type="range"
              min={6}
              max={24}
              value={simShiftHours}
              onChange={(e) => setSimShiftHours(Number(e.target.value))}
              className="w-full accent-indigo-400"
            />
          </div>

          <div className="bg-white/10 rounded-xl p-3 space-y-2">
            <div className="flex justify-between text-xs font-bold">
              <span>Target Bay Time</span>
              <span className="text-emerald-300">{simBayMins} mins</span>
            </div>
            <input
              type="range"
              min={15}
              max={120}
              step={5}
              value={simBayMins}
              onChange={(e) => setSimBayMins(Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </div>

          <div className="bg-white/10 rounded-xl p-3 space-y-2">
            <div className="flex justify-between text-xs font-bold">
              <span>Target Road Transit</span>
              <span className="text-emerald-300">{simTransitMins} mins</span>
            </div>
            <input
              type="range"
              min={10}
              max={90}
              step={5}
              value={simTransitMins}
              onChange={(e) => setSimTransitMins(Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </div>
        </div>

        {/* Simulation Results */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="bg-white/10 rounded-xl p-3">
            <span className="text-[10px] uppercase font-bold text-slate-300">Cycle Time / Visit</span>
            <div className="text-2xl font-extrabold mt-1">{simResult.cycleMins}m</div>
          </div>
          <div className="bg-white/10 rounded-xl p-3">
            <span className="text-[10px] uppercase font-bold text-slate-300">Trips / Lorry / Day</span>
            <div className="text-2xl font-extrabold mt-1">{simResult.tripsPerLorry}</div>
          </div>
          <div className="bg-indigo-600/60 border border-indigo-400/40 rounded-xl p-3">
            <span className="text-[10px] uppercase font-bold text-indigo-100">Simulated Daily Trips</span>
            <div className="text-2xl font-extrabold mt-1">{simResult.totalFleetTrips}</div>
          </div>
          <div className="bg-emerald-600/40 border border-emerald-400/40 rounded-xl p-3">
            <span className="text-[10px] uppercase font-bold text-emerald-100">Net Capacity Gain</span>
            <div className="text-2xl font-extrabold mt-1 flex items-center gap-1">
              <TrendingUp className="w-5 h-5" />
              {simResult.gain >= 0 ? `+${simResult.gain}` : simResult.gain} trips
            </div>
          </div>
        </div>
      </div>

      {/* Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Truck className="w-4 h-4 text-indigo-600" />
            Shuttle Lorry Utilization
          </h3>
          <div className="space-y-2">
            {lorryBreakdown.map((item) => (
              <div key={item.vehicle.id} className="flex items-center justify-between text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                <span className="font-extrabold text-slate-900">{item.vehicle.vehicleNumber}</span>
                <div className="flex items-center gap-3">
                  <span className="text-slate-500">
                    Avg Bay: <strong>{item.avgBay !== null ? `${item.avgBay}m` : "-"}</strong>
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-bold">
                    {item.visits} visits
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-600" />
            Delivery Point Bay Turnaround
          </h3>
          <div className="space-y-2">
            {pointBreakdown.map((item) => (
              <div key={item.location.id} className="flex items-center justify-between text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                <div>
                  <span className="font-extrabold text-indigo-700">{item.location.code}</span>
                  <span className="text-slate-600 ml-2">{item.location.name}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-slate-500">
                    Avg Bay: <strong>{item.avgBay !== null ? `${item.avgBay}m` : "-"}</strong>
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-800 font-bold">
                    {item.visits} visits
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
