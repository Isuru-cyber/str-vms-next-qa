"use client";

import React, { useMemo, useState, useEffect } from "react";
import Link from "next/link";
import {
  FileText,
  Truck,
  TrendingUp,
  PlusCircle,
  Combine,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  Sparkles,
  BarChart3,
  Building2,
  Layers,
  Package,
  ArrowRight,
  Calendar,
  Maximize2,
  X,
  Fuel,
  Scale,
  Box,
  Route as RouteIcon,
  DollarSign,
  Filter,
} from "lucide-react";
import { formatCurrency, formatNumber } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CostCalculator } from "@/lib/cost-calculator";
import {
  TrendPerformanceChart,
  FleetUtilDoughnutChart,
  CostBreakdownDoughnutChart,
  PlantComparisonBarChart,
} from "@/components/dashboard/DashboardCharts";

type DatePreset =
  | "TODAY"
  | "THIS_WEEK"
  | "THIS_MONTH"
  | "LAST_MONTH"
  | "LAST_3_MONTHS"
  | "ALL_TIME"
  | "CUSTOM";

type FullscreenChartId = "trend" | "cost_breakdown" | "plant_comparison" | "fleet_util" | null;

interface ExecutiveDashboardClientProps {
  initialTrips: any[];
  initialRequests: any[];
  initialVehicles: any[];
  initialPlants: any[];
  dieselRate: number;
  fuelRatesMap: Record<string, number>;
  currentMonthLabel: string;
}

function getColomboDateStr(dateInput: Date | string = new Date()): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function getPresetRange(preset: DatePreset): { from: string; to: string } {
  const todayStr = getColomboDateStr(new Date());
  const [y, m, d] = todayStr.split("-").map(Number);
  const today = new Date(y, m - 1, d);

  if (preset === "TODAY") {
    return { from: todayStr, to: todayStr };
  }
  if (preset === "THIS_WEEK") {
    const dayOfWeek = today.getDay();
    const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const mon = new Date(today);
    mon.setDate(today.getDate() + diffToMon);
    return { from: getColomboDateStr(mon), to: todayStr };
  }
  if (preset === "THIS_MONTH") {
    const first = new Date(y, m - 1, 1);
    return { from: getColomboDateStr(first), to: todayStr };
  }
  if (preset === "LAST_MONTH") {
    const first = new Date(y, m - 2, 1);
    const last = new Date(y, m - 1, 0);
    return { from: getColomboDateStr(first), to: getColomboDateStr(last) };
  }
  if (preset === "LAST_3_MONTHS") {
    const first = new Date(y, m - 3, 1);
    return { from: getColomboDateStr(first), to: todayStr };
  }
  return { from: "", to: "" };
}

export function ExecutiveDashboardClient({
  initialTrips,
  initialRequests,
  initialVehicles,
  initialPlants,
  dieselRate,
  fuelRatesMap,
  currentMonthLabel,
}: ExecutiveDashboardClientProps) {
  const [datePreset, setDatePreset] = useState<DatePreset>("THIS_MONTH");
  const defaultRange = useMemo(() => getPresetRange("THIS_MONTH"), []);
  const [customFrom, setCustomFrom] = useState<string>(defaultRange.from);
  const [customTo, setCustomTo] = useState<string>(defaultRange.to);
  const [selectedPlantId, setSelectedPlantId] = useState<string>("ALL");
  const [fullscreenChart, setFullscreenChart] = useState<FullscreenChartId>(null);

  // Close fullscreen modal on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreenChart(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handlePresetClick = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset !== "CUSTOM") {
      const r = getPresetRange(preset);
      setCustomFrom(r.from);
      setCustomTo(r.to);
    }
  };

  const activeRange = useMemo(() => {
    if (datePreset === "ALL_TIME") return { from: "", to: "" };
    if (datePreset === "CUSTOM") return { from: customFrom, to: customTo };
    return getPresetRange(datePreset);
  }, [datePreset, customFrom, customTo]);

  const inDateRange = (raw: string | Date | null | undefined): boolean => {
    if (!activeRange.from && !activeRange.to) return true;
    if (!raw) return false;
    const ds = getColomboDateStr(raw);
    if (!ds) return false;
    if (activeRange.from && ds < activeRange.from) return false;
    if (activeRange.to && ds > activeRange.to) return false;
    return true;
  };

  // Filtered Trips
  const filteredTrips = useMemo(() => {
    return initialTrips.filter((t) => {
      if (t.status === "CANCELLED") return false;
      if (!inDateRange(t.createdAt)) return false;
      if (selectedPlantId !== "ALL") {
        const pid = Number(selectedPlantId);
        const hasPlant = (t.tripRequests || []).some(
          (tr: any) => Number(tr.request?.plantId) === pid
        );
        if (!hasPlant) return false;
      }
      return true;
    });
  }, [initialTrips, activeRange, selectedPlantId]);

  // Filtered Requests
  const filteredRequests = useMemo(() => {
    return initialRequests.filter((r) => {
      if (!inDateRange(r.requiredDate || r.createdAt)) return false;
      if (selectedPlantId !== "ALL" && Number(r.plantId) !== Number(selectedPlantId)) {
        return false;
      }
      return true;
    });
  }, [initialRequests, activeRange, selectedPlantId]);

  // Compute Trip Costs & Unit Economics
  const computed = useMemo(() => {
    // Vehicle day trip counts for daily fixed proration
    const dayCounts: Record<string, Record<string, number>> = {};
    filteredTrips.forEach((t) => {
      const vId = String(t.vehicleId || t.vehicle?.id || "unknown");
      const dayKey = getColomboDateStr(t.createdAt);
      if (!dayCounts[vId]) dayCounts[vId] = {};
      dayCounts[vId][dayKey] = (dayCounts[vId][dayKey] || 0) + 1;
    });

    let totalKm = 0;
    let kmBasedSpend = 0;
    let adhocSpend = 0;
    let totalFuelCost = 0;
    let totalNetSavings = 0;
    let totalStandaloneCost = 0;
    let totalKg = 0;
    let totalCbm = 0;
    let totalBoxes = 0;
    let completedTripsCount = 0;
    let activeTripsCount = 0;

    const vehicleTripMap: Record<
      number,
      { vehicleNumber: string; category: string; trips: number; km: number; spend: number; paymentBasis: string }
    > = {};
    const plantMap: Record<
      string,
      { code: string; name: string; spend: number; kg: number; cbm: number; trips: Set<number>; requests: number }
    > = {};
    const dailyMap: Record<string, { count: number; km: number }> = {};

    initialPlants.forEach((p) => {
      const key = p.code || p.name;
      plantMap[key] = {
        code: p.code || p.name,
        name: p.name || p.code,
        spend: 0,
        kg: 0,
        cbm: 0,
        trips: new Set<number>(),
        requests: 0,
      };
    });

    const enrichedTrips = filteredTrips.map((t) => {
      const v = t.vehicle || {};
      const km = Number(t.plannedKm || 0);
      totalKm += km;

      const isCompleted = ["COMPLETED", "RECONCILED", "FINALIZED", "CLOSED"].includes(t.status);
      if (isCompleted) completedTripsCount++;
      else activeTripsCount++;

      const vIdStr = String(t.vehicleId || v.id || "unknown");
      const dayKey = getColomboDateStr(t.createdAt);
      const dayCount = dayCounts[vIdStr]?.[dayKey] || 1;
      const workingDaysShare = dayCount > 0 ? 1 / dayCount : 1;

      const isAdhoc =
        v.ownershipType === "ADHOC" ||
        v.ownershipType === "ADHOC_HIRED" ||
        t.paymentBasis === "ADHOC" ||
        !t.vehicleId;
      const isFixed =
        !isAdhoc &&
        (v.paymentBasis === "FIXED" ||
          v.ownershipType === "FIXED_CONTRACT" ||
          Number(v.monthlyFixedRate || 0) > 0);

      const tripDieselRate = CostCalculator.resolveTripDieselRate(t, fuelRatesMap, dieselRate);

      let tripCost = 0;
      let fuelCost = 0;
      if (isAdhoc) {
        tripCost = Number(t.totalTripCost ?? t.actualCost ?? t.estimatedCost ?? 0);
        adhocSpend += tripCost;
      } else if (isFixed) {
        tripCost = 0; // Accounted via monthly fixed lease
      } else {
        const bd = CostCalculator.calculateTripCost(km, v, tripDieselRate, workingDaysShare);
        tripCost = bd.total_trip_cost;
        fuelCost = bd.fuel_cost;
        kmBasedSpend += tripCost;
        totalFuelCost += fuelCost;
      }

      const linkedReqs = (t.tripRequests || []).map((tr: any) => {
        const r = tr.request || {};
        return {
          id: r.id || tr.requestId || 0,
          request_code: r.requestCode || "",
          planned_distance_km: Number(r.plannedDistanceKm || 0),
          required_kg: Number(r.requiredKg || 0),
          required_cbm: Number(r.requiredCbm || 0),
          box_count: Number(r.boxCount || 0),
          plant_code: r.plant?.code || r.plant?.name || "General",
          plant_name: r.plant?.name || r.plant?.code || "General",
        };
      });

      if (!isAdhoc && !isFixed && linkedReqs.length > 1) {
        const sav = CostCalculator.calculateConsolidationSavings(
          tripCost,
          v,
          linkedReqs,
          tripDieselRate
        );
        totalNetSavings += sav.net_savings || 0;
        totalStandaloneCost += sav.standalone_total_cost || 0;
      }

      const shares = CostCalculator.allocateRequestCostShare(tripCost, linkedReqs);

      linkedReqs.forEach((lr: any) => {
        totalKg += lr.required_kg;
        totalCbm += lr.required_cbm;
        totalBoxes += lr.box_count;
        if (!plantMap[lr.plant_code]) {
          plantMap[lr.plant_code] = {
            code: lr.plant_code,
            name: lr.plant_name,
            spend: 0,
            kg: 0,
            cbm: 0,
            trips: new Set<number>(),
            requests: 0,
          };
        }
        plantMap[lr.plant_code].trips.add(t.id);
        plantMap[lr.plant_code].requests += 1;
        plantMap[lr.plant_code].kg += lr.required_kg;
        plantMap[lr.plant_code].cbm += lr.required_cbm;
        plantMap[lr.plant_code].spend +=
          shares[lr.id]?.allocated_cost ??
          (linkedReqs.length > 0 ? tripCost / linkedReqs.length : 0);
      });

      // Daily trend bucket
      if (dayKey) {
        if (!dailyMap[dayKey]) dailyMap[dayKey] = { count: 0, km: 0 };
        dailyMap[dayKey].count += 1;
        dailyMap[dayKey].km += km;
      }

      // Vehicle usage map
      if (t.vehicleId) {
        if (!vehicleTripMap[t.vehicleId]) {
          vehicleTripMap[t.vehicleId] = {
            vehicleNumber: v.vehicleNumber || `VEH-${t.vehicleId}`,
            category: v.vehicleCategory || v.vehicleType || "Standard",
            trips: 0,
            km: 0,
            spend: 0,
            paymentBasis: isAdhoc ? "ADHOC" : isFixed ? "FIXED" : "KM_BASED",
          };
        }
        vehicleTripMap[t.vehicleId].trips += 1;
        vehicleTripMap[t.vehicleId].km += km;
        vehicleTripMap[t.vehicleId].spend += tripCost;
      }

      return { ...t, computedCost: tripCost, computedKm: km };
    });

    // Fixed fleet rent (monthly)
    let fixedFleetSpend = 0;
    const fixedVehicles = initialVehicles.filter(
      (v) => v.paymentBasis === "FIXED" || v.ownershipType === "FIXED_CONTRACT" || Number(v.monthlyFixedRate || 0) > 0
    );
    if (selectedPlantId === "ALL") {
      // Scale monthly fixed rate proportionally if preset is LAST_3_MONTHS, else 1 month for monthly views
      const monthsMultiplier = datePreset === "LAST_3_MONTHS" ? 3 : 1;
      fixedVehicles.forEach((v) => {
        fixedFleetSpend += Number(v.monthlyFixedRate || 0) * monthsMultiplier;
      });
    }

    const grandTotalSpend = kmBasedSpend + fixedFleetSpend + adhocSpend;
    const costPerKm = totalKm > 0 ? grandTotalSpend / totalKm : 0;
    const costPerKg = totalKg > 0 ? grandTotalSpend / totalKg : 0;
    const costPerCbm = totalCbm > 0 ? grandTotalSpend / totalCbm : 0;
    const savingsRoiPct =
      totalStandaloneCost > 0 ? (totalNetSavings / totalStandaloneCost) * 100 : 0;
    const completionPct =
      filteredTrips.length > 0 ? (completedTripsCount / filteredTrips.length) * 100 : 0;

    // Fleet utilization buckets
    let highlyUtilised = 0;
    let underUtilised = 0;
    let unusedVehicles = 0;
    let availableVehicles = 0;
    let allocatedVehicles = 0;

    initialVehicles.forEach((v) => {
      if (v.status === "AVAILABLE") availableVehicles++;
      else if (["ALLOCATED", "ON_TRIP"].includes(v.status)) allocatedVehicles++;
      const c = vehicleTripMap[v.id]?.trips || 0;
      if (c > 3) highlyUtilised++;
      else if (c >= 1) underUtilised++;
      else unusedVehicles++;
    });

    // Trend series sorted chronologically (last 14 active days or all days in range)
    const sortedDays = Object.keys(dailyMap).sort().slice(-14);
    const trendLabels = sortedDays.map((ds) => {
      const [yy, mm, dd] = ds.split("-").map(Number);
      return new Date(yy, mm - 1, dd).toLocaleDateString("en-US", {
        month: "short",
        day: "2-digit",
      });
    });
    const trendTrips = sortedDays.map((ds) => dailyMap[ds].count);
    const trendKm = sortedDays.map((ds) => Number(dailyMap[ds].km.toFixed(1)));

    const plantList = Object.values(plantMap)
      .filter((p) => p.requests > 0 || p.spend > 0)
      .sort((a, b) => b.spend - a.spend);

    const topVehicles = Object.values(vehicleTripMap)
      .sort((a, b) => b.km - a.km)
      .slice(0, 6);

    const pendingRequests = filteredRequests.filter((r) => r.status === "SUBMITTED");
    const urgentPending = pendingRequests.filter((r) =>
      ["URGENT", "CRITICAL"].includes(String(r.urgency || "").toUpperCase())
    ).length;

    return {
      enrichedTrips,
      totalTrips: filteredTrips.length,
      completedTripsCount,
      activeTripsCount,
      completionPct,
      totalKm,
      kmBasedSpend,
      fixedFleetSpend,
      adhocSpend,
      grandTotalSpend,
      totalFuelCost,
      totalNetSavings,
      savingsRoiPct,
      totalKg,
      totalCbm,
      totalBoxes,
      costPerKm,
      costPerKg,
      costPerCbm,
      availableVehicles,
      allocatedVehicles,
      totalVehicles: initialVehicles.length,
      highlyUtilised,
      underUtilised,
      unusedVehicles,
      trendLabels,
      trendTrips,
      trendKm,
      plantList,
      topVehicles,
      pendingRequests,
      urgentPending,
      totalRequestsCount: filteredRequests.length,
    };
  }, [filteredTrips, filteredRequests, initialVehicles, initialPlants, fuelRatesMap, dieselRate, selectedPlantId, datePreset]);

  const presetButtons: Array<{ id: DatePreset; label: string }> = [
    { id: "TODAY", label: "Today" },
    { id: "THIS_WEEK", label: "This Week" },
    { id: "THIS_MONTH", label: "This Month" },
    { id: "LAST_MONTH", label: "Last Month" },
    { id: "LAST_3_MONTHS", label: "Last 3 Months" },
    { id: "ALL_TIME", label: "All Time" },
    { id: "CUSTOM", label: "Custom Range" },
  ];

  const renderFullscreenChartBody = () => {
    if (fullscreenChart === "trend") {
      return (
        <TrendPerformanceChart
          labels={computed.trendLabels}
          tripsData={computed.trendTrips}
          kmData={computed.trendKm}
        />
      );
    }
    if (fullscreenChart === "cost_breakdown") {
      return (
        <CostBreakdownDoughnutChart
          kmBasedCost={computed.kmBasedSpend}
          fixedFleetCost={computed.fixedFleetSpend}
          adhocCost={computed.adhocSpend}
        />
      );
    }
    if (fullscreenChart === "plant_comparison") {
      return (
        <PlantComparisonBarChart
          labels={computed.plantList.map((p) => p.code)}
          spendData={computed.plantList.map((p) => Math.round(p.spend))}
          cbmData={computed.plantList.map((p) => Number(p.cbm.toFixed(3)))}
        />
      );
    }
    if (fullscreenChart === "fleet_util") {
      return (
        <FleetUtilDoughnutChart
          highlyUtilised={computed.highlyUtilised}
          underUtilised={computed.underUtilised}
          unusedVehicles={computed.unusedVehicles}
        />
      );
    }
    return null;
  };

  const fullscreenMeta: Record<Exclude<FullscreenChartId, null>, { title: string; subtitle: string; href: string; linkLabel: string }> = {
    trend: {
      title: "Daily Trips & Distance Trend",
      subtitle: `${computed.totalTrips} trips · ${formatNumber(computed.totalKm, 1)} KM total`,
      href: "/trips/full-details",
      linkLabel: "Open Full Trip Details",
    },
    cost_breakdown: {
      title: "Transport Spend Breakdown by Fleet Basis",
      subtitle: `Total Spend: ${formatCurrency(computed.grandTotalSpend)}`,
      href: "/reports",
      linkLabel: "Open Final Reports",
    },
    plant_comparison: {
      title: "Plant-wise Transport Spend & Cargo Volume (CBM)",
      subtitle: `${computed.plantList.length} active plants · ${formatNumber(computed.totalCbm, 3)} CBM`,
      href: "/analytics",
      linkLabel: "Open Executive Analytics",
    },
    fleet_util: {
      title: "Commercial Fleet Utilization Breakdown",
      subtitle: `${computed.totalVehicles} active vehicles · ${computed.highlyUtilised} highly utilised`,
      href: "/fleet/matrix",
      linkLabel: "Open Fleet Running Matrix",
    },
  };

  return (
    <div className="space-y-4 w-full min-w-0 pb-8">
      {/* 1. TOP ACTION & DATE RANGE FILTER BAR */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                FG Delivery Executive Command Center
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                {currentMonthLabel}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Live overview of trips, freight unit economics (Per KM / KG / CBM), fleet utilization &amp; final reports
            </p>
          </div>

          {/* Direct Quick Action Links */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href="/requests/create"
              className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>New Request</span>
            </Link>
            <Link
              href="/allocations/fg"
              className="h-8 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition"
            >
              <Combine className="w-3.5 h-3.5" />
              <span>Allocations</span>
            </Link>
            <Link
              href="/trips"
              className="h-8 px-3 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <Truck className="w-3.5 h-3.5 text-indigo-600" />
              <span>Delivery Trips</span>
            </Link>
            <Link
              href="/reports"
              className="h-8 px-3 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <BarChart3 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Final Reports</span>
            </Link>
            <Link
              href="/analytics"
              className="h-8 px-3 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-purple-600" />
              <span>Analytics</span>
            </Link>
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider inline-flex items-center gap-1 mr-1">
              <Calendar className="w-3.5 h-3.5" /> Period:
            </span>
            {presetButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => handlePresetClick(btn.id)}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  datePreset === btn.id
                    ? "bg-indigo-600 text-white shadow-2xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Custom Date Inputs */}
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => {
                  setCustomFrom(e.target.value);
                  setDatePreset("CUSTOM");
                }}
                className="text-[11px] font-semibold text-slate-700 bg-transparent focus:outline-none"
                title="From Date"
              />
              <span className="text-[10px] text-slate-400 font-bold">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => {
                  setCustomTo(e.target.value);
                  setDatePreset("CUSTOM");
                }}
                className="text-[11px] font-semibold text-slate-700 bg-transparent focus:outline-none"
                title="To Date"
              />
            </div>

            {/* Plant Filter */}
            <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 h-7">
              <Filter className="w-3 h-3 text-slate-400" />
              <select
                value={selectedPlantId}
                onChange={(e) => setSelectedPlantId(e.target.value)}
                className="text-[11px] font-semibold text-slate-700 bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Plants</option>
                {initialPlants.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* 2. PRIMARY FINANCIAL & UNIT ECONOMICS KPI CARDS (Per KM, Per KG, Per CBM, Spend, Savings) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* Grand Total Spend */}
        <Link
          href="/reports"
          className="group bg-white rounded-2xl border border-slate-200 hover:border-indigo-400 p-4 shadow-2xs transition flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Spend
            </span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <p className="text-xl font-black text-slate-900 tabular-nums tracking-tight">
              {formatCurrency(computed.grandTotalSpend)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
              <span>Fuel: {formatCurrency(computed.totalFuelCost)}</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-indigo-500 opacity-70 group-hover:opacity-100" />
            </p>
          </div>
        </Link>

        {/* Freight Rate Per KM */}
        <Link
          href="/reports/km-based"
          className="group bg-white rounded-2xl border border-slate-200 hover:border-blue-400 p-4 shadow-2xs transition flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Cost Per KM
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition">
              <RouteIcon className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <p className="text-xl font-black text-blue-700 tabular-nums tracking-tight">
              Rs. {formatNumber(computed.costPerKm, 2)}
              <span className="text-xs font-semibold text-slate-400 ml-1">/ km</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1 flex items-center justify-between tabular-nums">
              <span>{formatNumber(computed.totalKm, 1)} KM run</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-blue-500 opacity-70 group-hover:opacity-100" />
            </p>
          </div>
        </Link>

        {/* Freight Rate Per KG */}
        <Link
          href="/analytics"
          className="group bg-white rounded-2xl border border-slate-200 hover:border-purple-400 p-4 shadow-2xs transition flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Cost Per KG
            </span>
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center group-hover:bg-purple-600 group-hover:text-white transition">
              <Scale className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <p className="text-xl font-black text-purple-700 tabular-nums tracking-tight">
              Rs. {formatNumber(computed.costPerKg, 2)}
              <span className="text-xs font-semibold text-slate-400 ml-1">/ kg</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1 flex items-center justify-between tabular-nums">
              <span>{formatNumber(computed.totalKg, 0)} KG ({formatNumber(computed.totalKg / 1000, 1)} T)</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-purple-500 opacity-70 group-hover:opacity-100" />
            </p>
          </div>
        </Link>

        {/* Freight Rate Per CBM */}
        <Link
          href="/analytics"
          className="group bg-white rounded-2xl border border-slate-200 hover:border-teal-400 p-4 shadow-2xs transition flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Cost Per CBM
            </span>
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center group-hover:bg-teal-600 group-hover:text-white transition">
              <Box className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <p className="text-xl font-black text-teal-700 tabular-nums tracking-tight">
              Rs. {formatNumber(computed.costPerCbm, 2)}
              <span className="text-xs font-semibold text-slate-400 ml-1">/ cbm</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1 flex items-center justify-between tabular-nums">
              <span>{formatNumber(computed.totalCbm, 3)} CBM · {computed.totalBoxes.toLocaleString()} boxes</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-teal-500 opacity-70 group-hover:opacity-100" />
            </p>
          </div>
        </Link>

        {/* Consolidation Savings */}
        <Link
          href="/reports"
          className="group bg-gradient-to-br from-emerald-50 to-white rounded-2xl border border-emerald-200 hover:border-emerald-400 p-4 shadow-2xs transition flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Combine Savings
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <p className="text-xl font-black text-emerald-700 tabular-nums tracking-tight">
              {formatCurrency(computed.totalNetSavings)}
            </p>
            <p className="text-[11px] text-emerald-700/80 mt-1 flex items-center justify-between tabular-nums font-medium">
              <span>{computed.savingsRoiPct.toFixed(1)}% consolidation ROI</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" />
            </p>
          </div>
        </Link>
      </div>

      {/* 3. OPERATIONAL & REPORTS SUMMARY STRIP (Clickable Shortcuts) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Delivery Trips Summary */}
        <Link
          href="/trips"
          className="bg-white rounded-xl border border-slate-200 hover:border-indigo-300 p-3.5 shadow-2xs transition flex items-center justify-between"
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Delivery Trips
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl font-black text-slate-900 tabular-nums">
                {computed.totalTrips}
              </span>
              <span className="text-[11px] font-bold text-emerald-600">
                {computed.completedTripsCount} Completed ({computed.completionPct.toFixed(0)}%)
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {computed.activeTripsCount} Active / Allocated
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" />
          </div>
        </Link>

        {/* Pending Requests Queue */}
        <Link
          href="/requests"
          className="bg-white rounded-xl border border-slate-200 hover:border-amber-300 p-3.5 shadow-2xs transition flex items-center justify-between"
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Requests Queue
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl font-black text-slate-900 tabular-nums">
                {computed.pendingRequests.length}
              </span>
              <span className="text-[11px] font-bold text-amber-600">
                Pending ({computed.totalRequestsCount} total)
              </span>
            </div>
            <p className="text-[11px] text-rose-600 font-semibold mt-0.5">
              {computed.urgentPending > 0 ? `${computed.urgentPending} Urgent / Critical` : "No urgent backlog"}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
        </Link>

        {/* Fleet Readiness */}
        <Link
          href="/fleet/vehicles"
          className="bg-white rounded-xl border border-slate-200 hover:border-emerald-300 p-3.5 shadow-2xs transition flex items-center justify-between"
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Active Fleet Readiness
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl font-black text-emerald-700 tabular-nums">
                {computed.availableVehicles}
              </span>
              <span className="text-[11px] font-semibold text-slate-500">
                / {computed.totalVehicles} Available
              </span>
            </div>
            <p className="text-[11px] text-indigo-600 font-medium mt-0.5">
              {computed.allocatedVehicles} Currently Allocated
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </Link>

        {/* Fuel Rate & Report Shortcuts */}
        <Link
          href="/fuel-rates"
          className="bg-white rounded-xl border border-slate-200 hover:border-sky-300 p-3.5 shadow-2xs transition flex items-center justify-between"
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Monthly Fuel Index
            </p>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-xl font-black text-slate-900 tabular-nums">
                Rs. {formatNumber(dieselRate, 2)}
              </span>
              <span className="text-[11px] text-slate-400 font-semibold">/ L</span>
            </div>
            <p className="text-[11px] text-sky-600 font-semibold mt-0.5">
              Manage Monthly Diesel Rates →
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
            <Fuel className="w-5 h-5" />
          </div>
        </Link>
      </div>

      {/* Direct Reports Navigation Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Link
          href="/reports/km-based"
          className="bg-white rounded-xl border border-slate-200 hover:border-indigo-400 px-4 py-3 shadow-2xs transition flex items-center justify-between"
        >
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
              KM-Based Commercial Report
            </span>
            <p className="text-sm font-black text-slate-900 tabular-nums mt-0.5">
              {formatCurrency(computed.kmBasedSpend)}
            </p>
          </div>
          <span className="text-xs font-bold text-indigo-600 inline-flex items-center gap-1">
            Open <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>

        <Link
          href="/reports/fixed"
          className="bg-white rounded-xl border border-slate-200 hover:border-sky-400 px-4 py-3 shadow-2xs transition flex items-center justify-between"
        >
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-600">
              Fixed Contract Fleet Report
            </span>
            <p className="text-sm font-black text-slate-900 tabular-nums mt-0.5">
              {formatCurrency(computed.fixedFleetSpend)}
            </p>
          </div>
          <span className="text-xs font-bold text-sky-600 inline-flex items-center gap-1">
            Open <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>

        <Link
          href="/reports/adhoc"
          className="bg-white rounded-xl border border-slate-200 hover:border-amber-400 px-4 py-3 shadow-2xs transition flex items-center justify-between"
        >
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600">
              Outside &amp; Ad-Hoc Hires Report
            </span>
            <p className="text-sm font-black text-slate-900 tabular-nums mt-0.5">
              {formatCurrency(computed.adhocSpend)}
            </p>
          </div>
          <span className="text-xs font-bold text-amber-600 inline-flex items-center gap-1">
            Open <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>
      </div>

      {/* 4. INTERACTIVE CHARTS GRID (WITH FULLSCREEN EXPAND BUTTONS) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Chart 1: Daily Trips & Distance Trend */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Daily Trips &amp; Distance Trend
              </h2>
              <p className="text-[11px] text-slate-500">
                Trip dispatch volume vs route distance run (KM)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/trips/full-details"
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
              >
                Full Details <ArrowUpRight className="w-3 h-3" />
              </Link>
              <button
                type="button"
                onClick={() => setFullscreenChart("trend")}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 border border-slate-200 transition cursor-pointer"
                title="View Chart Fullscreen"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="h-[260px] w-full relative">
            {computed.trendLabels.length > 0 ? (
              <TrendPerformanceChart
                labels={computed.trendLabels}
                tripsData={computed.trendTrips}
                kmData={computed.trendKm}
              />
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No trip trend data in selected period.
              </div>
            )}
          </div>
        </div>

        {/* Chart 2: Spend Breakdown Doughnut */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Spend by Fleet Basis
              </h2>
              <p className="text-[11px] text-slate-500">
                KM-Based vs Fixed Lease vs Ad-Hoc
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/reports"
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
              >
                Reports <ArrowUpRight className="w-3 h-3" />
              </Link>
              <button
                type="button"
                onClick={() => setFullscreenChart("cost_breakdown")}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 border border-slate-200 transition cursor-pointer"
                title="View Chart Fullscreen"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="h-[260px] w-full relative">
            <CostBreakdownDoughnutChart
              kmBasedCost={computed.kmBasedSpend}
              fixedFleetCost={computed.fixedFleetSpend}
              adhocCost={computed.adhocSpend}
            />
          </div>
        </div>

        {/* Chart 3: Plant-wise Spend & Cargo Volume */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-indigo-600" />
                <span>Plant-wise Spend &amp; Volume (CBM)</span>
              </h2>
              <p className="text-[11px] text-slate-500">
                Proportional freight spend allocation &amp; cargo volume per plant
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/analytics"
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
              >
                Analytics <ArrowUpRight className="w-3 h-3" />
              </Link>
              <button
                type="button"
                onClick={() => setFullscreenChart("plant_comparison")}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 border border-slate-200 transition cursor-pointer"
                title="View Chart Fullscreen"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="h-[250px] w-full relative">
            {computed.plantList.length > 0 ? (
              <PlantComparisonBarChart
                labels={computed.plantList.map((p) => p.code)}
                spendData={computed.plantList.map((p) => Math.round(p.spend))}
                cbmData={computed.plantList.map((p) => Number(p.cbm.toFixed(3)))}
              />
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No plant spend data in selected period.
              </div>
            )}
          </div>
        </div>

        {/* Chart 4: Fleet Utilization + Top Vehicles */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Fleet Utilization &amp; Top Vehicles
              </h2>
              <p className="text-[11px] text-slate-500">
                Activity distribution across active fleet
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/fleet/matrix"
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
              >
                Matrix <ArrowUpRight className="w-3 h-3" />
              </Link>
              <button
                type="button"
                onClick={() => setFullscreenChart("fleet_util")}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 border border-slate-200 transition cursor-pointer"
                title="View Chart Fullscreen"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center flex-1">
            <div className="h-[170px] relative">
              <FleetUtilDoughnutChart
                highlyUtilised={computed.highlyUtilised}
                underUtilised={computed.underUtilised}
                unusedVehicles={computed.unusedVehicles}
              />
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between p-2 rounded-lg bg-emerald-50 border border-emerald-100">
                <span className="font-semibold text-emerald-800">High (&gt;3 trips)</span>
                <span className="font-black text-emerald-700 tabular-nums">{computed.highlyUtilised}</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-amber-50 border border-amber-100">
                <span className="font-semibold text-amber-800">Moderate (1–3)</span>
                <span className="font-black text-amber-700 tabular-nums">{computed.underUtilised}</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-slate-100 border border-slate-200">
                <span className="font-semibold text-slate-700">Idle (0 trips)</span>
                <span className="font-black text-slate-700 tabular-nums">{computed.unusedVehicles}</span>
              </div>
            </div>
          </div>

          {computed.topVehicles.length > 0 && (
            <div className="mt-3 pt-2.5 border-t border-slate-100">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Top Active Vehicles (Distance)
              </p>
              <div className="space-y-1">
                {computed.topVehicles.slice(0, 4).map((v) => (
                  <div key={v.vehicleNumber} className="flex items-center justify-between text-xs py-1">
                    <span className="font-bold text-slate-800">
                      {v.vehicleNumber}{" "}
                      <span className="text-[10px] font-normal text-slate-400">({v.trips} trips)</span>
                    </span>
                    <span className="font-mono font-semibold text-indigo-700 tabular-nums">
                      {formatNumber(v.km, 1)} KM
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 5. RECENT DELIVERY TRIPS & PENDING REQUESTS TABLES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Recent Trips */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900">Recent Delivery Trips</h3>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold">
              <Link href="/trips/full-details" className="text-slate-500 hover:text-indigo-600">
                Full Details
              </Link>
              <Link href="/trips" className="text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1">
                All Trips <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-2 px-3">Trip No</th>
                  <th className="py-2 px-3">Vehicle</th>
                  <th className="py-2 px-3">Route</th>
                  <th className="py-2 px-3 text-right">Distance</th>
                  <th className="py-2 px-3 text-right">Cost</th>
                  <th className="py-2 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {computed.enrichedTrips.slice(0, 7).map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 font-bold">
                      <Link href={`/trips/${t.id}`} className="text-indigo-600 hover:underline">
                        {t.tripNo}
                      </Link>
                    </td>
                    <td className="py-2 px-3 font-semibold text-slate-800">
                      {t.vehicle?.vehicleNumber || "Unassigned"}
                    </td>
                    <td className="py-2 px-3 text-slate-600 truncate max-w-[180px]" title={t.route?.routeName || ""}>
                      {t.route?.routeName || "-"}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {formatNumber(t.computedKm, 1)} km
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {t.computedCost > 0 ? formatCurrency(t.computedCost) : "-"}
                    </td>
                    <td className="py-2 px-3 text-center">
                      <StatusBadge status={t.status} />
                    </td>
                  </tr>
                ))}
                {computed.enrichedTrips.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">
                      No trips found in this date range.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pending Requests Queue */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Pending Requests ({computed.pendingRequests.length})
              </h3>
            </div>
            <Link
              href="/allocations/fg"
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
            >
              Allocate Now <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100 max-h-[310px] overflow-y-auto">
            {computed.pendingRequests.slice(0, 8).map((req) => (
              <Link
                key={req.id}
                href={`/requests/${req.id}`}
                className="px-4 py-2.5 hover:bg-slate-50 flex items-center justify-between gap-2 transition"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-indigo-700">{req.requestCode}</span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      {req.plant?.code || "Plant"}
                    </span>
                    {["URGENT", "CRITICAL"].includes(String(req.urgency || "").toUpperCase()) && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                        {req.urgency}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {req.fromLocation?.locationName || "-"} → {req.toLocation?.locationName || "-"}
                  </p>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <p className="text-xs font-bold text-slate-800">
                    {formatNumber(Number(req.requiredKg || 0), 0)} KG
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {Number(req.requiredCbm || 0).toFixed(3)} CBM
                  </p>
                </div>
              </Link>
            ))}
            {computed.pendingRequests.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-400">
                <Clock className="w-5 h-5 mx-auto mb-1.5 text-emerald-500" />
                All requests in this period have been allocated!
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 6. FULLSCREEN CHART MODAL */}
      {fullscreenChart && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={() => setFullscreenChart(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {fullscreenMeta[fullscreenChart].title}
                </h3>
                <p className="text-xs text-slate-500">
                  {fullscreenMeta[fullscreenChart].subtitle}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={fullscreenMeta[fullscreenChart].href}
                  className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                >
                  <span>{fullscreenMeta[fullscreenChart].linkLabel}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => setFullscreenChart(null)}
                  className="h-8 w-8 rounded-lg bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 inline-flex items-center justify-center cursor-pointer transition"
                  title="Close Fullscreen (Esc)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 p-5 min-h-0 relative">
              {renderFullscreenChartBody()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
