"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  DollarSign,
  Truck,
  Building2,
  Calendar,
  Fuel,
  TrendingUp,
  Search,
  Download,
  Gauge,
  Package,
  Layers,
  MapPin,
  Eye,
  EyeOff,
  CheckCircle2,
  SlidersHorizontal,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import { formatNumber, formatCurrency, matchesReportDateFilter, resolveReportDateRange, type ReportDateRangeMode } from "@/lib/utils";
import { useServerDateRangeData } from "@/hooks/useServerDateRangeData";
import { CostCalculator } from "@/lib/cost-calculator";
import { buildDirectRouteKmMaps, resolveRequestStandaloneKm } from "@/lib/route-distance";
import { TablePagination, usePagination } from "@/components/ui/TablePagination";
import { DualExcelExportButton, downloadExcelSheet } from "@/components/ui/DualExcelExportButton";

export interface CostOperationReportsClientProps {
  operationType: "FIXED" | "KM_BASED" | "ADHOC";
  title: string;
  description: string;
  initialTrips: any[];
  initialRequests: any[];
  initialVehicles: any[];
  initialPlants: any[];
  initialRoutes?: any[];
  dieselRate: number;
  fuelRatesMap?: Record<string, number>;
  currentMonth: string;
}

function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const csvBody = [
    headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(","),
    ...rows.map((row) =>
      row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")
    ),
  ].join("\n");
  const blob = new Blob(["\uFEFF" + csvBody], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function CostOperationReportsClient({
  operationType,
  title,
  description,
  initialTrips = [],
  initialRequests = [],
  initialVehicles = [],
  initialPlants = [],
  initialRoutes = [],
  dieselRate = 382.0,
  fuelRatesMap,
  currentMonth = "2026-10",
}: CostOperationReportsClientProps) {
  const routeKmMaps = useMemo(() => buildDirectRouteKmMaps(initialRoutes), [initialRoutes]);
  const [activeSubTab, setActiveSubTab] = useState<"trips" | "cost_share" | "statements" | "plants">("trips");
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [dateRangeMode, setDateRangeMode] = useState<ReportDateRangeMode>("by_month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [selectedPlant, setSelectedPlant] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showKpiCards, setShowKpiCards] = useState(false);

  const resolvedRange = useMemo(
    () => resolveReportDateRange(dateRangeMode, selectedMonth, customFrom, customTo),
    [dateRangeMode, selectedMonth, customFrom, customTo]
  );

  const { trips: liveTrips, isLoadingRange } = useServerDateRangeData({
    scope: "reports",
    initialTrips,
    initialRequests,
    startDate: resolvedRange?.startDate || "",
    endDate: resolvedRange?.endDate || "",
  });

  // 1. FILTER VEHICLES BELONGING TO THIS OPERATION TYPE
  const operationVehicles = useMemo(() => {
    return initialVehicles.filter((v) => {
      if (operationType === "FIXED") {
        return v.paymentBasis === "FIXED" || Number(v.monthlyFixedRate || 0) > 0;
      }
      if (operationType === "ADHOC") {
        return v.ownershipType === "ADHOC" || v.paymentBasis === "ADHOC";
      }
      // KM_BASED: Commercial vehicles that are not FIXED and not ADHOC
      return (
        v.paymentBasis !== "FIXED" &&
        v.paymentBasis !== "ADHOC" &&
        v.ownershipType !== "ADHOC" &&
        Number(v.monthlyFixedRate || 0) === 0
      );
    });
  }, [initialVehicles, operationType]);

  const vehicleIdSet = useMemo(() => {
    return new Set(operationVehicles.map((v) => v.id));
  }, [operationVehicles]);

  // 2. FILTER TRIPS MATCHING THIS OPERATION AND SELECTED DATE RANGE
  const monthTrips = useMemo(() => {
    return liveTrips.filter((t) => {
      if (!["COMPLETED", "RECONCILED", "FINALIZED", "CLOSED"].includes(t.status)) return false;
      const dateStr = t.createdAt || t.startDate || "";
      if (!matchesReportDateFilter(dateStr, dateRangeMode, selectedMonth, customFrom, customTo)) return false;

      if (selectedPlant) {
        const hasPlant = (t.tripRequests || []).some(
          (tr: any) => tr.request?.plant?.code === selectedPlant || String(tr.request?.plantId) === selectedPlant
        );
        if (!hasPlant) return false;
      }

      // Check vehicle linkage or trip-level paymentBasis
      const v = t.vehicle || {};
      const isVehicleMatched = v.id ? vehicleIdSet.has(v.id) : false;

      if (operationType === "FIXED") {
        return isVehicleMatched || t.paymentBasis === "FIXED" || v.paymentBasis === "FIXED";
      }
      if (operationType === "ADHOC") {
        if (t.paymentBasis === "PICKUP" || t.allocationMode === "PICKUP") return false;
        return (
          isVehicleMatched ||
          t.paymentBasis === "ADHOC" ||
          v.paymentBasis === "ADHOC" ||
          v.ownershipType === "ADHOC" ||
          t.transporterName
        );
      }
      // KM_BASED
      if (
        v.paymentBasis === "FIXED" ||
        v.ownershipType === "ADHOC" ||
        t.paymentBasis === "ADHOC" ||
        t.paymentBasis === "PICKUP" ||
        t.allocationMode === "PICKUP"
      ) {
        return false;
      }
      return isVehicleMatched || t.paymentBasis === "KM_BASED" || v.paymentBasis === "KM_BASED";
    });
  }, [liveTrips, dateRangeMode, selectedMonth, customFrom, customTo, vehicleIdSet, operationType]);

  // Calculate day counts per vehicle for fixed proration
  const vehicleDayTripCounts = useMemo(() => {
    const counts: Record<string, Record<string, number>> = {};
    monthTrips.forEach((t) => {
      const vId = String(t.vehicleId || t.vehicle?.id || "unknown");
      const tripDate = String(t.createdAt || "").substring(0, 10);
      if (!counts[vId]) counts[vId] = {};
      counts[vId][tripDate] = (counts[vId][tripDate] || 0) + 1;
    });
    return counts;
  }, [monthTrips]);

  // Process Detailed Trip Costs
  const processedTripCosts = useMemo(() => {
    return monthTrips.map((t) => {
      const v = t.vehicle || {};
      const vId = String(t.vehicleId || v.id || "unknown");
      const tripDate = String(t.createdAt || "").substring(0, 10);
      const km = Number(t.actualKm) > 0 ? Number(t.actualKm) : Number(t.plannedKm || 0);

      const dayTripsCount = vehicleDayTripCounts[vId]?.[tripDate] || 1;
      const workingDaysShare = dayTripsCount > 0 ? 1.0 / dayTripsCount : 1.0;

      const isAdhoc =
        operationType === "ADHOC" ||
        v.ownershipType === "ADHOC" ||
        t.paymentBasis === "ADHOC" ||
        t.paymentBasis === "PICKUP" ||
        t.allocationMode === "PICKUP";
      const tripDieselRate = CostCalculator.resolveTripDieselRate(t, fuelRatesMap, dieselRate);

      const costComp = isAdhoc
        ? {
            km,
            diesel_rate: 0,
            fuel_consumption: 0,
            fuel_cost_per_km: 0,
            running_cost_per_km: 0,
            profit_per_km: 0,
            per_km_rate: 0,
            fuel_cost: 0,
            running_cost: 0,
            driver_profit: 0,
            fixed_daily_cost: 0,
            total_trip_cost: Number(t.totalTripCost ?? t.actualCost ?? t.estimatedCost ?? 0),
          }
        : CostCalculator.calculateTripCost(km, v, tripDieselRate, workingDaysShare);

      // Process linked cargo requests
      const tripRoute = t.routeId ? initialRoutes.find((rt: any) => rt.id === t.routeId) || null : null;
      const linkedReqs = (t.tripRequests || []).map((tr: any) => {
        const r = tr.request || {};
        const resolved = resolveRequestStandaloneKm(r.fromLocationId, r.toLocationId, routeKmMaps, tripRoute);
        return {
          id: r.id || tr.requestId,
          requestCode: r.requestCode || `REQ-${r.id}`,
          directKm: resolved.km ?? 0,
          requiredCbm: Number(r.requiredCbm || r.volumeCbm || 0),
          requiredKg: Number(r.requiredKg || r.weightKg || 0),
          itemDescription: r.itemDescription || "-",
          requiredDate: String(r.requiredDate || "").substring(0, 10),
          plantCode: r.plant?.code || r.plantCode || "Plant",
          fromName: r.fromLocation?.locationName || r.fromName || "-",
          toName: r.toLocation?.locationName || r.toName || "-",
        };
      });

      const isFixed = !isAdhoc && (operationType === "FIXED" || v.paymentBasis === "FIXED" || v.ownershipType === "FIXED_CONTRACT");
      const reqShares = CostCalculator.allocateRequestCostShare(costComp.total_trip_cost, linkedReqs as any);
      const savings = isAdhoc || isFixed
        ? {
            standalone_total_cost: costComp.total_trip_cost,
            actual_combined_cost: costComp.total_trip_cost,
            net_savings: 0,
            savings_pct: 0,
            is_consolidated: false,
            standalone_breakdown: [],
          }
        : CostCalculator.calculateConsolidationSavings(costComp.total_trip_cost, v, linkedReqs as any, tripDieselRate);

      return {
        ...t,
        vehicleNumber: v.vehicleNumber || t.transporterName || "Unassigned",
        vehicleCategory: v.vehicleCategory || v.vehicleType || "Standard Fleet",
        driverName: t.driver?.name || "Assigned Driver",
        driverMobile: t.driver?.mobile || "-",
        routeName: t.route?.routeName || "Consolidated Multi-Stop Route",
        calcKm: km,
        ...costComp,
        linkedRequests: linkedReqs,
        requestShares: reqShares,
        consolidationSavings: savings,
      };
    });
  }, [monthTrips, vehicleDayTripCounts, fuelRatesMap, dieselRate, operationType]);

  // Flattened Request Cost Allocation List (Sub-Tab 2: Cost Share)
  const flattenedRequestCosts = useMemo(() => {
    const list: any[] = [];
    processedTripCosts.forEach((t) => {
      (t.linkedRequests || []).forEach((lr: any) => {
        const share = t.requestShares[lr.id] || { allocated_cost: 0, share_pct: 0 };
        list.push({
          requestId: lr.id,
          requestCode: lr.requestCode,
          plantCode: lr.plantCode,
          fromName: lr.fromName,
          toName: lr.toName,
          itemDescription: lr.itemDescription,
          cbm: lr.requiredCbm,
          kg: lr.requiredKg,
          requiredDate: lr.requiredDate,
          tripId: t.id,
          tripNo: t.tripNo || `TRIP-${t.id}`,
          vehicleNumber: t.vehicleNumber,
          vehicleCategory: t.vehicleCategory,
          tripKm: t.calcKm,
          tripTotalCost: t.total_trip_cost,
          sharePct: share.share_pct,
          allocatedCost: share.allocated_cost,
        });
      });
    });
    return list;
  }, [processedTripCosts]);

  // Vehicle / Transporter Settlements (Sub-Tab 3: Vehicle Statement)
  const vehicleStatements = useMemo(() => {
    if (operationType === "FIXED") {
      return operationVehicles.map((v) => {
        const vTrips = processedTripCosts.filter((t) => String(t.vehicleId || t.vehicle?.id) === String(v.id));
        const monthRunKm = vTrips.reduce((sum, t) => sum + Number(t.calcKm || 0), 0);
        const settle = CostCalculator.calculateFixedFleetSettlement(v, monthRunKm);
        return {
          id: v.id,
          identifier: v.vehicleNumber,
          category: v.vehicleCategory || v.vehicleType || "Fixed Truck",
          tripsCount: vTrips.length,
          baseRent: settle.base_rent,
          kmLimit: settle.km_limit,
          actualRunKm: settle.actual_km,
          extraKm: settle.extra_km,
          extraKmRate: settle.extra_km_rate,
          extraCharge: settle.extra_charge,
          totalPayout: settle.total_payout,
          trips: vTrips,
        };
      });
    }

    if (operationType === "ADHOC") {
      // Group by Transporter or Vehicle Number
      const transporterMap: Record<string, { transporter: string; tripsCount: number; totalCost: number; totalKm: number; totalCbm: number; totalKg: number }> = {};
      processedTripCosts.forEach((t) => {
        const name = t.transporterName || t.vehicle?.transporterName || t.vehicleNumber || "Ad-Hoc Vendor";
        if (!transporterMap[name]) {
          transporterMap[name] = { transporter: name, tripsCount: 0, totalCost: 0, totalKm: 0, totalCbm: 0, totalKg: 0 };
        }
        transporterMap[name].tripsCount += 1;
        transporterMap[name].totalCost += t.total_trip_cost;
        transporterMap[name].totalKm += t.calcKm;
        t.linkedRequests.forEach((lr: any) => {
          transporterMap[name].totalCbm += lr.requiredCbm;
          transporterMap[name].totalKg += lr.requiredKg;
        });
      });
      return Object.values(transporterMap);
    }

    // KM_BASED Operations
    return operationVehicles.map((v) => {
      const vTrips = processedTripCosts.filter((t) => String(t.vehicleId || t.vehicle?.id) === String(v.id));
      const totalKm = vTrips.reduce((sum, t) => sum + Number(t.calcKm || 0), 0);
      const totalFuelCost = vTrips.reduce((sum, t) => sum + Number(t.fuel_cost || 0), 0);
      const totalRunningCost = vTrips.reduce((sum, t) => sum + Number(t.running_cost || 0), 0);
      const totalDriverProfit = vTrips.reduce((sum, t) => sum + Number(t.driver_profit || 0), 0);
      const totalCost = vTrips.reduce((sum, t) => sum + Number(t.total_trip_cost || 0), 0);

      return {
        id: v.id,
        identifier: v.vehicleNumber,
        category: v.vehicleCategory || v.vehicleType || "Commercial KM Fleet",
        tripsCount: vTrips.length,
        totalKm,
        totalFuelCost,
        totalRunningCost,
        totalDriverProfit,
        totalPayout: totalCost,
        effectiveRatePerKm: totalKm > 0 ? totalCost / totalKm : 0,
        trips: vTrips,
      };
    });
  }, [operationVehicles, processedTripCosts, operationType]);

  // Plant Cost Allocation (Sub-Tab 4: Plant Allocation)
  const plantAllocations = useMemo(() => {
    const plantMap: Record<string, { code: string; name: string; tripsCount: Set<number>; totalCost: number; totalCbm: number; totalKg: number; requestCount: number }> = {};
    
    // Initialize with master plants
    initialPlants.forEach((p) => {
      plantMap[p.code] = {
        code: p.code,
        name: p.name || p.code,
        tripsCount: new Set(),
        totalCost: 0,
        totalCbm: 0,
        totalKg: 0,
        requestCount: 0,
      };
    });

    flattenedRequestCosts.forEach((rc) => {
      const code = rc.plantCode || "OTHER";
      if (!plantMap[code]) {
        plantMap[code] = {
          code,
          name: code,
          tripsCount: new Set(),
          totalCost: 0,
          totalCbm: 0,
          totalKg: 0,
          requestCount: 0,
        };
      }
      plantMap[code].tripsCount.add(rc.tripId);
      plantMap[code].totalCost += rc.allocatedCost;
      plantMap[code].totalCbm += rc.cbm;
      plantMap[code].totalKg += rc.kg;
      plantMap[code].requestCount += 1;
    });

    return Object.values(plantMap).map((p) => ({
      code: p.code,
      name: p.name,
      tripsCount: p.tripsCount.size,
      requestCount: p.requestCount,
      totalCost: p.totalCost,
      totalCbm: p.totalCbm,
      totalKg: p.totalKg,
      costPerCbm: p.totalCbm > 0 ? p.totalCost / p.totalCbm : 0,
      costPerKg: p.totalKg > 0 ? p.totalCost / p.totalKg : 0,
    })).filter((p) => p.tripsCount > 0 || p.requestCount > 0 || initialPlants.some((ip) => ip.code === p.code));
  }, [flattenedRequestCosts, initialPlants]);

  // Filtered lists by Search Query
  const filteredTripCosts = useMemo(() => {
    if (!searchQuery.trim()) return processedTripCosts;
    const q = searchQuery.toLowerCase();
    return processedTripCosts.filter(
      (t) =>
        (t.tripNo || "").toLowerCase().includes(q) ||
        (t.vehicleNumber || "").toLowerCase().includes(q) ||
        (t.driverName || "").toLowerCase().includes(q) ||
        (t.routeName || "").toLowerCase().includes(q)
    );
  }, [processedTripCosts, searchQuery]);

  const filteredRequestCosts = useMemo(() => {
    if (!searchQuery.trim()) return flattenedRequestCosts;
    const q = searchQuery.toLowerCase();
    return flattenedRequestCosts.filter(
      (rc) =>
        (rc.requestCode || "").toLowerCase().includes(q) ||
        (rc.tripNo || "").toLowerCase().includes(q) ||
        (rc.vehicleNumber || "").toLowerCase().includes(q) ||
        (rc.plantCode || "").toLowerCase().includes(q)
    );
  }, [flattenedRequestCosts, searchQuery]);

  // KPI Calculations
  const kpiTotalSpend = useMemo(() => {
    if (operationType === "FIXED") {
      return (vehicleStatements as any[]).reduce((sum, v) => sum + Number(v.totalPayout || 0), 0);
    }
    return processedTripCosts.reduce((sum, t) => sum + Number(t.total_trip_cost || 0), 0);
  }, [processedTripCosts, vehicleStatements, operationType]);

  const kpiTotalKm = useMemo(() => {
    return processedTripCosts.reduce((sum, t) => sum + Number(t.calcKm || 0), 0);
  }, [processedTripCosts]);

  const kpiTotalTrips = processedTripCosts.length;
  const kpiAvgCostPerTrip = kpiTotalTrips > 0 ? kpiTotalSpend / kpiTotalTrips : 0;
  const kpiAvgCostPerKm = kpiTotalKm > 0 ? kpiTotalSpend / kpiTotalKm : 0;

  const tripsPagination = usePagination(filteredTripCosts, 50, `cost_${operationType}_trips`);
  const costSharePagination = usePagination(filteredRequestCosts, 50, `cost_${operationType}_share`);

  // Excel Export Handler (Filtered vs Full Period)
  const handleExport = (mode: "filtered" | "full" = "filtered") => {
    const suffix = mode === "full" ? "FULL" : "FILTERED";
    const filename = `STR_${operationType}_${activeSubTab}_${suffix}_${selectedMonth}.xlsx`;
    if (activeSubTab === "trips") {
      const source = mode === "full" ? processedTripCosts : filteredTripCosts;
      const rows = source.map((t) => {
        const planned = Number(t.plannedKm || 0);
        const actual = Number(t.actualKm || 0);
        const variance = actual > 0 ? Number((actual - planned).toFixed(1)) : "-";
        return {
          "Trip No": t.tripNo || `TRIP-${t.id}`,
          "Date": (t.createdAt || "").substring(0, 10),
          "Vehicle": t.vehicleNumber,
          "Category": t.vehicleCategory,
          "Driver": t.driverName,
          "Route": t.routeName,
          "Route Distance (KM)": Number(planned.toFixed(1)),
          "Actual Distance (KM)": actual > 0 ? Number(actual.toFixed(1)) : "-",
          "Effective Distance (KM)": Number(t.calcKm.toFixed(1)),
          "Variance (KM)": variance,
          "Fuel Cost (Rs.)": Number(t.fuel_cost.toFixed(2)),
          "Running Cost (Rs.)": Number(t.running_cost.toFixed(2)),
          "Driver Profit (Rs.)": Number(t.driver_profit.toFixed(2)),
          "Daily Fixed (Rs.)": Number(t.fixed_daily_cost.toFixed(2)),
          "Total Cost (Rs.)": Number(t.total_trip_cost.toFixed(2)),
          "Consolidation Savings (Rs.)": Number((t.consolidationSavings?.net_savings || 0).toFixed(2)),
        };
      });
      downloadExcelSheet(rows, "TripCosts", filename);
    } else if (activeSubTab === "cost_share") {
      const source = mode === "full" ? flattenedRequestCosts : filteredRequestCosts;
      const rows = source.map((rc) => ({
        "Request Code": rc.requestCode,
        "Required Date": rc.requiredDate,
        "Plant": rc.plantCode,
        "From": rc.fromName,
        "To": rc.toName,
        "Description": rc.itemDescription,
        "Volume (CBM)": Number(rc.cbm.toFixed(3)),
        "Weight (KG)": Number(rc.kg.toFixed(0)),
        "Trip No": rc.tripNo,
        "Vehicle": rc.vehicleNumber,
        "Share %": `${rc.sharePct}%`,
        "Allocated Cost (Rs.)": Number(rc.allocatedCost.toFixed(2)),
      }));
      downloadExcelSheet(rows, "CostShare", filename);
    } else if (activeSubTab === "statements") {
      if (operationType === "FIXED") {
        const rows = (vehicleStatements as any[]).map((v) => ({
          "Vehicle Number": v.identifier,
          "Category": v.category,
          "Trips": v.tripsCount,
          "Base Rent (Rs.)": Number(v.baseRent.toFixed(2)),
          "KM Limit": v.kmLimit,
          "Actual Run KM": Number(v.actualRunKm.toFixed(1)),
          "Extra KM": Number(v.extraKm.toFixed(1)),
          "Extra Rate (Rs.)": Number(v.extraKmRate.toFixed(2)),
          "Extra Charge (Rs.)": Number(v.extraCharge.toFixed(2)),
          "Total Payout (Rs.)": Number(v.totalPayout.toFixed(2)),
        }));
        downloadExcelSheet(rows, "VehicleStatements", filename);
      } else if (operationType === "ADHOC") {
        const rows = (vehicleStatements as any[]).map((v) => ({
          "Transporter / Vehicle": v.transporter,
          "Trips Count": v.tripsCount,
          "Run KM": Number(v.totalKm.toFixed(1)),
          "Total Volume (CBM)": Number(v.totalCbm.toFixed(3)),
          "Total Weight (KG)": Number(v.totalKg.toFixed(0)),
          "Total Payout (Rs.)": Number(v.totalCost.toFixed(2)),
        }));
        downloadExcelSheet(rows, "AdhocStatements", filename);
      } else {
        const rows = (vehicleStatements as any[]).map((v) => ({
          "Vehicle Number": v.identifier,
          "Category": v.category,
          "Trips": v.tripsCount,
          "Run KM": Number(v.totalKm.toFixed(1)),
          "Fuel Cost (Rs.)": Number(v.totalFuelCost.toFixed(2)),
          "Running Cost (Rs.)": Number(v.totalRunningCost.toFixed(2)),
          "Driver Profit (Rs.)": Number(v.totalDriverProfit.toFixed(2)),
          "Total Payable (Rs.)": Number(v.totalPayout.toFixed(2)),
          "Cost/KM (Rs.)": Number(v.effectiveRatePerKm.toFixed(2)),
        }));
        downloadExcelSheet(rows, "KmStatements", filename);
      }
    } else if (activeSubTab === "plants") {
      const rows = plantAllocations.map((p) => ({
        "Plant Code": p.code,
        "Plant Name": p.name,
        "Trips Count": p.tripsCount,
        "Requests": p.requestCount,
        "CBM Moved": Number(p.totalCbm.toFixed(3)),
        "KG Moved": Number(p.totalKg.toFixed(0)),
        "Allocated Cost (Rs.)": Number(p.totalCost.toFixed(2)),
        "Cost / CBM (Rs.)": Number(p.costPerCbm.toFixed(2)),
        "Cost / KG (Rs.)": Number(p.costPerKg.toFixed(2)),
      }));
      downloadExcelSheet(rows, "PlantAllocations", filename);
    }
  };

  const getBadgeStyle = () => {
    if (operationType === "FIXED") return "bg-purple-50 text-purple-700 border-purple-200";
    if (operationType === "KM_BASED") return "bg-blue-50 text-blue-700 border-blue-200";
    return "bg-amber-50 text-amber-700 border-amber-200";
  };

  return (
    <div data-fullscreen-root="true" className="w-full space-y-2 flex flex-col min-h-0 md:h-[calc(100vh-68px)] md:overflow-hidden">
      {/* 1. TOP HEADER & TOOLBAR */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-2.5 sm:p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 font-bold shrink-0">
            {operationType === "FIXED" ? (
              <Building2 className="w-5 h-5" />
            ) : operationType === "KM_BASED" ? (
              <Gauge className="w-5 h-5" />
            ) : (
              <Truck className="w-5 h-5" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-slate-800">{title}</h1>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase ${getBadgeStyle()}`}>
                {operationType.replace("_", " ")}
              </span>
            </div>
            <p className="text-xs text-slate-500">{description}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto justify-end">
          {/* Date Range Mode & Month Selector */}
          <select
            value={dateRangeMode}
            onChange={(e) => setDateRangeMode(e.target.value as ReportDateRangeMode)}
            className="h-8 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 text-slate-700"
          >
            <option value="by_month">By Month</option>
            <option value="today">Today</option>
            <option value="this_week">This Week</option>
            <option value="this_month">This Month</option>
            <option value="last_month">Last Month</option>
            <option value="custom">Custom Range</option>
          </select>
          {isLoadingRange && (
            <span className="text-[11px] font-semibold text-blue-600 animate-pulse whitespace-nowrap">
              Loading...
            </span>
          )}

          {dateRangeMode === "by_month" && (
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="text-xs font-semibold bg-transparent text-slate-700 focus:outline-none cursor-pointer"
              />
            </div>
          )}

          {dateRangeMode === "custom" && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-8 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2 text-slate-700"
              />
              <span className="text-xs text-slate-400">–</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-8 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2 text-slate-700"
              />
            </div>
          )}

          {/* Plant Filter */}
          {initialPlants.length > 0 && (
            <select
              value={selectedPlant}
              onChange={(e) => setSelectedPlant(e.target.value)}
              className="h-8 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 text-slate-700"
            >
              <option value="">All Plants</option>
              {initialPlants.map((p: any) => (
                <option key={p.id || p.code} value={p.code}>
                  {p.code}
                </option>
              ))}
            </select>
          )}

          {/* Dual Excel Export Button */}
          <DualExcelExportButton
            onExportFiltered={() => handleExport("filtered")}
            onExportFull={() => handleExport("full")}
            filteredCount={
              activeSubTab === "trips"
                ? filteredTripCosts.length
                : activeSubTab === "cost_share"
                ? filteredRequestCosts.length
                : activeSubTab === "statements"
                ? (vehicleStatements as any[]).length
                : plantAllocations.length
            }
            fullCount={
              activeSubTab === "trips"
                ? processedTripCosts.length
                : activeSubTab === "cost_share"
                ? flattenedRequestCosts.length
                : activeSubTab === "statements"
                ? (vehicleStatements as any[]).length
                : plantAllocations.length
            }
            label="Export Excel"
          />

          {/* Toggle KPI Cards Visibility */}
          <button
            type="button"
            onClick={() => setShowKpiCards((prev) => !prev)}
            className="h-8 w-8 inline-flex items-center justify-center text-slate-500 hover:text-indigo-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition cursor-pointer shrink-0"
            title={showKpiCards ? "Hide Summary Cards" : "Show Summary Cards"}
          >
            {showKpiCards ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* 2. KPI SUMMARY CARDS */}
      {showKpiCards && (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-400 block uppercase">Total Period Spend</span>
          <span className="text-lg font-bold text-slate-900 block mt-0.5">{formatCurrency(kpiTotalSpend)}</span>
          <span className="text-[10px] text-slate-500 font-medium">All approved expenses</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-400 block uppercase">Operational Trips</span>
          <span className="text-lg font-bold text-indigo-700 block mt-0.5">{kpiTotalTrips} Trips</span>
          <span className="text-[10px] text-slate-500 font-medium">{formatNumber(kpiTotalKm, 1)} Total KM</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-400 block uppercase">Average Cost / Trip</span>
          <span className="text-lg font-bold text-emerald-700 block mt-0.5">{formatCurrency(kpiAvgCostPerTrip)}</span>
          <span className="text-[10px] text-slate-500 font-medium">Per dispatch cycle</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-400 block uppercase">Average Cost / KM</span>
          <span className="text-lg font-bold text-blue-700 block mt-0.5">Rs. {formatNumber(kpiAvgCostPerKm, 2)}</span>
          <span className="text-[10px] text-slate-500 font-medium">Fleet efficiency rate</span>
        </div>
      </div>
      )}

      {/* 3. FOUR SUB-PAGES / TABS BAR */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-2 flex flex-col sm:flex-row items-center justify-between gap-2 shrink-0">
        <div className="flex items-center flex-nowrap gap-1.5 overflow-x-auto no-scrollbar w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveSubTab("trips")}
            title="Trip Costs"
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              activeSubTab === "trips"
                ? "bg-indigo-600 text-white shadow-2xs"
                : "bg-slate-50 hover:bg-slate-100 text-slate-600"
            }`}
          >
            <Truck className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">1. Trip Costs</span>
            <span className="xl:hidden">Trips</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/20">
              {processedTripCosts.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("cost_share")}
            title="Cost Share"
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              activeSubTab === "cost_share"
                ? "bg-indigo-600 text-white shadow-2xs"
                : "bg-slate-50 hover:bg-slate-100 text-slate-600"
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">2. Cost Share</span>
            <span className="xl:hidden">Share</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/20">
              {flattenedRequestCosts.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("statements")}
            title="Vehicle Statement"
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              activeSubTab === "statements"
                ? "bg-indigo-600 text-white shadow-2xs"
                : "bg-slate-50 hover:bg-slate-100 text-slate-600"
            }`}
          >
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">3. Vehicle Statement</span>
            <span className="xl:hidden">Vehicles</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/20">
              {(vehicleStatements as any[]).length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("plants")}
            title="Plant Allocation"
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              activeSubTab === "plants"
                ? "bg-indigo-600 text-white shadow-2xs"
                : "bg-slate-50 hover:bg-slate-100 text-slate-600"
            }`}
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">4. Plant Allocation</span>
            <span className="xl:hidden">Plants</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/20">
              {plantAllocations.length}
            </span>
          </button>
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search trip, vehicle, request..."
            className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
          />
        </div>
      </div>

      {/* 4. SUB-TAB TABLES CONTAINER */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden flex-1 flex flex-col min-h-0">
        {/* ======================================================== */}
        {/* SUB-TAB 1: TRIP COSTS TABLE */}
        {/* ======================================================== */}
        {activeSubTab === "trips" && (
          <div className="flex-1 flex flex-col min-h-0">
          <div className="overflow-auto flex-1 min-h-0">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-100 text-gray-700 font-bold uppercase text-[10px] tracking-wider border-b border-gray-200 sticky top-0 z-20 shadow-xs">
                <tr>
                  <th className="py-2.5 px-3 whitespace-nowrap">Trip Number</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Date</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Vehicle</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Category</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Driver</th>
                  <th className="py-2.5 px-3 min-w-[200px]">Route Corridor</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Distance (KM)</th>
                  {operationType !== "ADHOC" && (
                    <>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Fuel (Rs.)</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Running (Rs.)</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Profit (Rs.)</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Day Fixed (Rs.)</th>
                    </>
                  )}
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Total Cost</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap pr-4">Consolidation Savings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredTripCosts.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="p-8 text-center text-slate-400 font-medium">
                      No operational trips recorded for {selectedMonth} under {operationType.replace("_", " ")}.
                    </td>
                  </tr>
                ) : (
                  tripsPagination.paginatedItems.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 font-bold whitespace-nowrap">
                        <Link
                          href={`/trips/${t.id}`}
                          className="text-indigo-600 hover:text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-lg inline-flex items-center gap-1 group shadow-2xs"
                        >
                          <span>{t.tripNo || `TRIP-${t.id}`}</span>
                          <ExternalLink className="w-3 h-3 opacity-50 group-hover:opacity-100" />
                        </Link>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {(t.createdAt || "").substring(0, 10)}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                        {t.vehicleNumber}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {t.vehicleCategory}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {t.driverName}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 font-medium truncate max-w-[240px]" title={t.routeName}>
                        {t.routeName}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                        {formatNumber(t.calcKm, 1)} KM
                      </td>
                      {operationType !== "ADHOC" && (
                        <>
                          <td className="py-2.5 px-3 text-right text-slate-600 whitespace-nowrap">
                            {formatNumber(t.fuel_cost, 2)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-600 whitespace-nowrap">
                            {formatNumber(t.running_cost, 2)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-600 whitespace-nowrap">
                            {formatNumber(t.driver_profit, 2)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-600 whitespace-nowrap">
                            {formatNumber(t.fixed_daily_cost, 2)}
                          </td>
                        </>
                      )}
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                        {formatCurrency(t.total_trip_cost)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-700 whitespace-nowrap pr-4">
                        {t.consolidationSavings?.net_savings > 0 ? (
                          <span className="bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                            +{formatCurrency(t.consolidationSavings.net_savings)}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            currentPage={tripsPagination.currentPage}
            totalPages={tripsPagination.totalPages}
            totalItems={tripsPagination.totalItems}
            pageSize={tripsPagination.pageSize}
            onPageChange={tripsPagination.setCurrentPage}
            onPageSizeChange={tripsPagination.setPageSize}
            itemLabel="trips"
          />
          </div>
        )}

        {/* ======================================================== */}
        {/* SUB-TAB 2: COST SHARE (REQUEST-WISE) TABLE */}
        {/* ======================================================== */}
        {activeSubTab === "cost_share" && (
          <div className="flex-1 flex flex-col min-h-0">
          <div className="overflow-auto flex-1 min-h-0">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-100 text-gray-700 font-bold uppercase text-[10px] tracking-wider border-b border-gray-200 sticky top-0 z-20 shadow-xs">
                <tr>
                  <th className="py-2.5 px-3 whitespace-nowrap">Request ID</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Plant</th>
                  <th className="py-2.5 px-3 min-w-[180px]">From ➔ To</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Cargo Volume</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Weight (KG)</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Trip Number</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Vehicle</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Trip Total (Rs.)</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Share %</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap pr-4">Allocated Cost (Rs.)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredRequestCosts.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-8 text-center text-slate-400 font-medium">
                      No linked request cost shares found for {selectedMonth}.
                    </td>
                  </tr>
                ) : (
                  costSharePagination.paginatedItems.map((rc, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 font-bold whitespace-nowrap">
                        <Link
                          href={`/requests/${rc.requestId}`}
                          className="text-indigo-600 hover:text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-lg inline-flex items-center gap-1 group shadow-2xs"
                        >
                          <span>{rc.requestCode}</span>
                          <ExternalLink className="w-3 h-3 opacity-50 group-hover:opacity-100" />
                        </Link>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                        {rc.plantCode}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 font-medium truncate max-w-[200px]" title={`${rc.fromName} -> ${rc.toName}`}>
                        {rc.fromName} ➔ {rc.toName}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-800 font-semibold whitespace-nowrap">
                        {formatNumber(rc.cbm, 3)} CBM
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-800 font-semibold whitespace-nowrap">
                        {formatNumber(rc.kg, 0)} KG
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-medium text-slate-700">
                        {rc.tripNo}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-medium text-slate-700">
                        {rc.vehicleNumber}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-600 whitespace-nowrap">
                        {formatCurrency(rc.tripTotalCost)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-indigo-700 whitespace-nowrap">
                        {rc.sharePct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap pr-4">
                        {formatCurrency(rc.allocatedCost)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            currentPage={costSharePagination.currentPage}
            totalPages={costSharePagination.totalPages}
            totalItems={costSharePagination.totalItems}
            pageSize={costSharePagination.pageSize}
            onPageChange={costSharePagination.setCurrentPage}
            onPageSizeChange={costSharePagination.setPageSize}
            itemLabel="requests"
          />
          </div>
        )}

        {/* ======================================================== */}
        {/* SUB-TAB 3: VEHICLE / TRANSPORTER STATEMENT */}
        {/* ======================================================== */}
        {activeSubTab === "statements" && (
          <div className="overflow-auto flex-1 min-h-0">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-100 text-gray-700 font-bold uppercase text-[10px] tracking-wider border-b border-gray-200 sticky top-0 z-20 shadow-xs">
                <tr>
                  <th className="py-2.5 px-3 whitespace-nowrap">
                    {operationType === "ADHOC" ? "Transporter / Vendor" : "Vehicle Number"}
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Category / Type</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Trips Done</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Run KM</th>
                  {operationType === "FIXED" && (
                    <>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Monthly Rent</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">KM Limit</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Extra KM</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Extra KM Rate</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Extra Charge</th>
                    </>
                  )}
                  {operationType === "KM_BASED" && (
                    <>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Fuel Index</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Running Cost</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Driver Profit</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Cost / KM</th>
                    </>
                  )}
                  {operationType === "ADHOC" && (
                    <>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Total CBM Moved</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Total KG Moved</th>
                    </>
                  )}
                  <th className="py-2.5 px-3 text-right whitespace-nowrap pr-4">Total Payout (Rs.)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(vehicleStatements as any[]).length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-8 text-center text-slate-400 font-medium">
                      No vehicle settlement records found for {selectedMonth}.
                    </td>
                  </tr>
                ) : (
                  (vehicleStatements as any[]).map((v, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                        {v.identifier || v.transporter}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {v.category || "On-Demand"}
                      </td>
                      <td className="py-2.5 px-3 text-center font-semibold text-indigo-700 whitespace-nowrap">
                        {v.tripsCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium text-slate-800 whitespace-nowrap">
                        {formatNumber(v.actualRunKm || v.totalKm || 0, 1)} KM
                      </td>
                      {operationType === "FIXED" && (
                        <>
                          <td className="py-2.5 px-3 text-right font-semibold text-slate-800 whitespace-nowrap">
                            {formatCurrency(v.baseRent)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-600 whitespace-nowrap">
                            {formatNumber(v.kmLimit, 0)} KM
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {v.extraKm > 0 ? (
                              <span className="font-bold text-rose-600">+{formatNumber(v.extraKm, 1)} KM</span>
                            ) : (
                              <span className="text-emerald-600 font-semibold">Within limit</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-600 whitespace-nowrap">
                            Rs. {formatNumber(v.extraKmRate, 2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-slate-800 whitespace-nowrap">
                            {formatCurrency(v.extraCharge)}
                          </td>
                        </>
                      )}
                      {operationType === "KM_BASED" && (
                        <>
                          <td className="py-2.5 px-3 text-right text-slate-600 whitespace-nowrap">
                            {formatCurrency(v.totalFuelCost)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-600 whitespace-nowrap">
                            {formatCurrency(v.totalRunningCost)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-600 whitespace-nowrap">
                            {formatCurrency(v.totalDriverProfit)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-indigo-700 whitespace-nowrap">
                            Rs. {formatNumber(v.effectiveRatePerKm, 2)}
                          </td>
                        </>
                      )}
                      {operationType === "ADHOC" && (
                        <>
                          <td className="py-2.5 px-3 text-right font-semibold text-slate-800 whitespace-nowrap">
                            {formatNumber(v.totalCbm, 3)} CBM
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-slate-800 whitespace-nowrap">
                            {formatNumber(v.totalKg, 0)} KG
                          </td>
                        </>
                      )}
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-800 whitespace-nowrap pr-4">
                        {formatCurrency(v.totalPayout || v.totalCost)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ======================================================== */}
        {/* SUB-TAB 4: PLANT ALLOCATION TABLE */}
        {/* ======================================================== */}
        {activeSubTab === "plants" && (
          <div className="overflow-auto flex-1 min-h-0">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-100 text-gray-700 font-bold uppercase text-[10px] tracking-wider border-b border-gray-200 sticky top-0 z-20 shadow-xs">
                <tr>
                  <th className="py-2.5 px-3 whitespace-nowrap">Plant Code</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Plant Name</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Trips Count</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Requests</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Volume Moved (CBM)</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Weight Moved (KG)</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Cost / CBM</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Cost / KG</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap pr-4">Total Plant Spend (Rs.)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {plantAllocations.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-400 font-medium">
                      No plant cost allocations found for {selectedMonth}.
                    </td>
                  </tr>
                ) : (
                  plantAllocations.map((p, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 font-bold text-indigo-700 whitespace-nowrap">
                        {p.code}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800 whitespace-nowrap">
                        {p.name}
                      </td>
                      <td className="py-2.5 px-3 text-center font-semibold text-slate-800 whitespace-nowrap">
                        {p.tripsCount}
                      </td>
                      <td className="py-2.5 px-3 text-center font-semibold text-slate-800 whitespace-nowrap">
                        {p.requestCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium text-slate-700 whitespace-nowrap">
                        {formatNumber(p.totalCbm, 3)} CBM
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium text-slate-700 whitespace-nowrap">
                        {formatNumber(p.totalKg, 0)} KG
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-indigo-700 whitespace-nowrap">
                        Rs. {formatNumber(p.costPerCbm, 2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-indigo-700 whitespace-nowrap">
                        Rs. {formatNumber(p.costPerKg, 2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap pr-4">
                        {formatCurrency(p.totalCost)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
