"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Truck,
  Search,
  User,
  Layers,
  CheckCircle2,
  Calendar,
  Gauge,
  X,
  RotateCcw,
  AlertCircle,
  FileSpreadsheet,
  Eye,
  Ticket,
  ScanLine,
  Plus,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatNumber } from "@/lib/utils";
import { getTripReopenBlockReason, type TripLockConfig } from "@/lib/constants";
import { TablePagination, usePagination } from "@/components/ui/TablePagination";
import { DualExcelExportButton, downloadExcelSheet } from "@/components/ui/DualExcelExportButton";

interface TripItem {
  id: number;
  tripNo: string;
  status: string;
  plannedKm: number | string | null;
  actualKm: number | string | null;
  varianceKm?: number | string | null;
  varianceReason?: string | null;
  totalTripCost: number | string | null;
  createdAt: string | Date;
  vehicle: {
    id: number;
    vehicleNumber: string;
    vehicleType: string;
  } | null;
  driver: {
    id: number;
    name: string;
    mobile: string;
  } | null;
  route: {
    id: number;
    routeName: string;
    routeCode: string;
  } | null;
  allocationMode?: string | null;
  paymentBasis?: string | null;
  pickupVehicleNo?: string | null;
  pickupVehicleType?: string | null;
  pickupDriverName?: string | null;
  pickupDriverMobile?: string | null;
  pickupPartyName?: string | null;
  gatePasses?: Array<{
    id: number;
    gatePassNo: string;
    status?: string | null;
  }>;
  reconciliations?: Array<{
    id: number;
    gatePassNo?: string;
    matchStatus?: string;
  }>;
  tripRequests: Array<{
    loadingSequence?: number | null;
    request: {
      id: number;
      requestCode: string;
      plant?: { code: string } | null;
      fromLocation?: { locationName: string } | null;
      toLocation?: { locationName: string } | null;
      requiredKg?: number | string | null;
      requiredCbm?: number | string | null;
      boxCount?: number | null;
      invoiceNumbers?: string | null;
    };
  }>;
}

interface TripsRegistryProps {
  initialTrips: TripItem[];
  canEnterOdometer?: boolean;
  canManageGatePass?: boolean;
  canReopenTrip?: boolean;
  tripLockConfig?: TripLockConfig | null;
}

export const TripsRegistry: React.FC<TripsRegistryProps> = ({
  initialTrips,
  canEnterOdometer = true,
  canManageGatePass = true,
  canReopenTrip = false,
  tripLockConfig = null,
}) => {
  const router = useRouter();
  const [trips, setTrips] = useState<TripItem[]>(initialTrips);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ALLOCATED" | "DISPATCHED" | "COMPLETED">("ALL");
  const [kmFilter, setKmFilter] = useState<"ALL" | "PENDING" | "LOGGED">("ALL");
  const [gpFilter, setGpFilter] = useState<"ALL" | "HAS_GP" | "NEEDS_GP">("ALL");
  const [plantFilter, setPlantFilter] = useState<string>("");
  const [dateRangeFilter, setDateRangeFilter] = useState<string>("this_month");

  // KM Modal State
  const [kmModalOpen, setKmModalOpen] = useState(false);
  const [selectedTrip, setSelectedTrip] = useState<TripItem | null>(null);
  const [actualKmInput, setActualKmInput] = useState<string>("");
  const [varianceReasonPreset, setVarianceReasonPreset] = useState<string>("");
  const [varianceReasonCustom, setVarianceReasonCustom] = useState<string>("");
  const [savingKm, setSavingKm] = useState(false);
  const [kmError, setKmError] = useState<string | null>(null);

  // Gate Pass Modal State
  const [gpModalOpen, setGpModalOpen] = useState(false);
  const [selectedTripForGp, setSelectedTripForGp] = useState<TripItem | null>(null);
  const [gatePassList, setGatePassList] = useState<string[]>([]);
  const [gatePassInput, setGatePassInput] = useState("");
  const [savingGp, setSavingGp] = useState(false);
  const [gpError, setGpError] = useState<string | null>(null);
  const [gpSuccess, setGpSuccess] = useState<string | null>(null);

  // Reopen Modal State
  const [reopenModalOpen, setReopenModalOpen] = useState(false);
  const [selectedTripForReopen, setSelectedTripForReopen] = useState<TripItem | null>(null);
  const [reopenReason, setReopenReason] = useState("");
  const [reopeningTrip, setReopeningTrip] = useState(false);
  const [reopenError, setReopenError] = useState<string | null>(null);
  const [reopenSuccess, setReopenSuccess] = useState<string | null>(null);
  const [reopenWarnings, setReopenWarnings] = useState<string[]>([]);

  // Counts based on the 4-step workflow
  const countAllocated = useMemo(
    () => trips.filter((t) => ["ASSIGNED", "ALLOCATED"].includes(t.status)).length,
    [trips]
  );
  const countDispatched = useMemo(
    () =>
      trips.filter((t) =>
        ["DISPATCHED", "READY_FOR_LOADING", "GATE_PASS_ISSUED", "IN_TRANSIT"].includes(t.status)
      ).length,
    [trips]
  );
  const countCompleted = useMemo(
    () =>
      trips.filter((t) =>
        ["COMPLETED", "RECONCILED", "FINALIZED", "CLOSED"].includes(t.status)
      ).length,
    [trips]
  );
  const countPendingKm = useMemo(
    () =>
      trips.filter(
        (t) =>
          ["DISPATCHED", "READY_FOR_LOADING", "GATE_PASS_ISSUED", "IN_TRANSIT", "COMPLETED", "RECONCILED", "FINALIZED", "CLOSED"].includes(
            t.status
          ) && (!t.actualKm || Number(t.actualKm) === 0)
      ).length,
    [trips]
  );
  const countHasGp = useMemo(
    () => trips.filter((t) => (t.gatePasses && t.gatePasses.length > 0)).length,
    [trips]
  );
  const countNeedsGp = useMemo(
    () => trips.filter((t) => (!t.gatePasses || t.gatePasses.length === 0)).length,
    [trips]
  );

  const filterTabs = [
    { id: "ALL" as const, label: "All Trips", count: trips.length },
    { id: "ALLOCATED" as const, label: "Allocated", count: countAllocated },
    { id: "COMPLETED" as const, label: "Completed", count: countCompleted },
  ];

  // Date boundary check
  const isDateInRange = (dateStr: string | Date, range: string) => {
    if (!range) return true;
    const d = new Date(dateStr);
    const now = new Date();

    if (range === "today") {
      return (
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate()
      );
    }
    if (range === "this_week") {
      const currentDay = now.getDay();
      const diffToMonday = currentDay === 0 ? -6 : 1 - currentDay;
      const monday = new Date(now);
      monday.setDate(now.getDate() + diffToMonday);
      monday.setHours(0, 0, 0, 0);
      return d >= monday;
    }
    if (range === "last_week") {
      const currentDay = now.getDay();
      const diffToMonday = currentDay === 0 ? -6 : 1 - currentDay;
      const lastMonday = new Date(now);
      lastMonday.setDate(now.getDate() + diffToMonday - 7);
      lastMonday.setHours(0, 0, 0, 0);

      const lastSunday = new Date(lastMonday);
      lastSunday.setDate(lastMonday.getDate() + 6);
      lastSunday.setHours(23, 59, 59, 999);

      return d >= lastMonday && d <= lastSunday;
    }
    if (range === "this_month") {
      return (
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth()
      );
    }
    if (range === "last_month") {
      const lastMonth = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
      const lastMonthYear = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
      return d.getFullYear() === lastMonthYear && d.getMonth() === lastMonth;
    }
    return true;
  };

  const filteredTrips = useMemo(() => {
    return trips.filter((t) => {
      const query = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !query ||
        t.tripNo.toLowerCase().includes(query) ||
        (t.vehicle?.vehicleNumber || t.pickupVehicleNo || "").toLowerCase().includes(query) ||
        (t.driver?.name || t.pickupDriverName || t.pickupPartyName || "").toLowerCase().includes(query) ||
        (t.route?.routeName || "").toLowerCase().includes(query) ||
        (t.gatePasses && t.gatePasses.some((gp) => gp.gatePassNo.toLowerCase().includes(query))) ||
        t.tripRequests.some((tr) => tr.request.requestCode.toLowerCase().includes(query));

      let matchesStatus = true;
      if (statusFilter === "ALL") {
        matchesStatus = true;
      } else if (statusFilter === "ALLOCATED") {
        matchesStatus = ["ASSIGNED", "ALLOCATED"].includes(t.status);
      } else if (statusFilter === "DISPATCHED") {
        matchesStatus = ["DISPATCHED", "READY_FOR_LOADING", "GATE_PASS_ISSUED", "IN_TRANSIT"].includes(t.status);
      } else if (statusFilter === "COMPLETED") {
        matchesStatus = ["COMPLETED", "RECONCILED", "FINALIZED", "CLOSED"].includes(t.status);
      }

      let matchesKm = true;
      const hasActualKm = Number(t.actualKm) > 0;
      if (kmFilter === "PENDING") {
        matchesKm = !hasActualKm;
      } else if (kmFilter === "LOGGED") {
        matchesKm = hasActualKm;
      }

      let matchesGp = true;
      const hasGatePass = t.gatePasses && t.gatePasses.length > 0;
      if (gpFilter === "HAS_GP") {
        matchesGp = Boolean(hasGatePass);
      } else if (gpFilter === "NEEDS_GP") {
        matchesGp = !hasGatePass;
      }

      const matchesDate = isDateInRange(t.createdAt, dateRangeFilter);
      const matchesPlant = !plantFilter || t.tripRequests.some((tr) => tr.request.plant?.code === plantFilter);

      return matchesSearch && matchesStatus && matchesKm && matchesGp && matchesDate && matchesPlant;
    });
  }, [trips, searchQuery, statusFilter, kmFilter, gpFilter, dateRangeFilter, plantFilter]);

  const availablePlants = useMemo(() => {
    const codes = new Set<string>();
    trips.forEach((t) =>
      t.tripRequests.forEach((tr) => {
        if (tr.request.plant?.code) codes.add(tr.request.plant.code);
      })
    );
    return Array.from(codes).sort();
  }, [trips]);

  const pagination = usePagination(filteredTrips, 50, "trips");
  const visibleTrips = pagination.paginatedItems;

  const resetFilters = () => {
    setSearchQuery("");
    setStatusFilter("ALL");
    setKmFilter("ALL");
    setGpFilter("ALL");
    setPlantFilter("");
    setDateRangeFilter("");
  };

  const hasActiveFilters = searchQuery || statusFilter !== "ALL" || kmFilter !== "ALL" || gpFilter !== "ALL" || plantFilter !== "" || dateRangeFilter !== "";

  // Open Reopen Completed Trip Modal
  const openReopenModal = (trip: TripItem) => {
    setSelectedTripForReopen(trip);
    setReopenReason("");
    setReopenError(null);
    setReopenSuccess(null);
    setReopenWarnings([]);
    setReopenModalOpen(true);
  };

  const handleReopenTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTripForReopen) return;
    if (!reopenReason.trim() || reopenReason.trim().length < 5) {
      setReopenError("Please provide an explanatory reason of at least 5 characters.");
      return;
    }

    setReopeningTrip(true);
    setReopenError(null);
    setReopenWarnings([]);
    try {
      const res = await fetch(`/api/trips/${selectedTripForReopen.id}/reopen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reopenReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to reopen trip.");
      }

      if (data.warnings && data.warnings.length > 0) {
        setReopenWarnings(data.warnings);
      }

      // Update in local state: status reverted to "ASSIGNED"
      setTrips((prevTrips) =>
        prevTrips.map((t) => {
          if (t.id === selectedTripForReopen.id) {
            return {
              ...t,
              status: "ASSIGNED",
            };
          }
          return t;
        })
      );

      setReopenSuccess(data.message || "Trip reopened to ASSIGNED successfully.");
      setTimeout(() => {
        setReopenModalOpen(false);
        setReopenSuccess(null);
        setReopenWarnings([]);
      }, 1500);
    } catch (err: any) {
      setReopenError(err.message || "Error reopening trip.");
    } finally {
      setReopeningTrip(false);
    }
  };

  // Open KM Entry Modal
  const openKmModal = (trip: TripItem) => {
    setSelectedTrip(trip);
    setActualKmInput(trip.actualKm ? String(trip.actualKm) : "");
    const existingReason = trip.varianceReason || "";
    const knownPresets = [
      "Within Tolerance / Normal",
      "Driver Home Travel (Approved)",
      "Fuel Station Detour",
      "Traffic / Highway Detour",
      "Customer Bay Repositioning",
    ];
    if (knownPresets.includes(existingReason)) {
      setVarianceReasonPreset(existingReason);
      setVarianceReasonCustom("");
    } else if (existingReason) {
      setVarianceReasonPreset("Other");
      setVarianceReasonCustom(existingReason);
    } else {
      setVarianceReasonPreset("Within Tolerance / Normal");
      setVarianceReasonCustom("");
    }
    setKmError(null);
    setKmModalOpen(true);
  };

  // Save Actual KM
  const handleSaveKm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrip) return;

    const parsedKm = parseFloat(actualKmInput);
    if (isNaN(parsedKm) || parsedKm < 0) {
      setKmError("Please enter a valid actual distance in kilometers (0 or greater).");
      return;
    }

    const finalReason =
      varianceReasonPreset === "Other"
        ? varianceReasonCustom.trim()
        : varianceReasonPreset;

    setSavingKm(true);
    setKmError(null);

    try {
      const res = await fetch(`/api/trips/${selectedTrip.id}/odometer`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actualKm: parsedKm,
          varianceReason: finalReason || null,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to update actual KM.");
      }

      // Update local state
      const planned = Number(selectedTrip.plannedKm || 0);
      const varKm = parsedKm - planned;

      setTrips((prev) =>
        prev.map((t) => {
          if (t.id === selectedTrip.id) {
            return {
              ...t,
              actualKm: parsedKm,
              varianceKm: varKm,
              varianceReason: finalReason,
            };
          }
          return t;
        })
      );

      setKmModalOpen(false);
      router.refresh();
    } catch (err: any) {
      setKmError(err.message || "An error occurred while saving.");
    } finally {
      setSavingKm(false);
    }
  };

  // Clear Actual KM (Revert to Route KM)
  const handleClearKm = async () => {
    if (!selectedTrip) return;
    setSavingKm(true);
    setKmError(null);
    try {
      const res = await fetch(`/api/trips/${selectedTrip.id}/odometer`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actualKm: null }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to clear actual KM.");
      }
      setTrips((prev) =>
        prev.map((t) =>
          t.id === selectedTrip.id
            ? { ...t, actualKm: null, varianceKm: null, varianceReason: null }
            : t
        )
      );
      setKmModalOpen(false);
      router.refresh();
    } catch (err: any) {
      setKmError(err.message || "An error occurred.");
    } finally {
      setSavingKm(false);
    }
  };

  // Export to Excel (Filtered vs Full)
  const buildTripExportRows = (source: TripItem[]) =>
    source.map((t) => {
      const planned = Number(t.plannedKm || 0);
      const actual = Number(t.actualKm || 0);
      const variance = actual > 0 ? actual - planned : null;
      const totalKg = t.tripRequests.reduce((s, tr) => s + Number(tr.request.requiredKg || 0), 0);
      const totalCbm = t.tripRequests.reduce((s, tr) => s + Number(tr.request.requiredCbm || 0), 0);
      const plantCodes = Array.from(
        new Set(t.tripRequests.map((tr) => tr.request.plant?.code).filter(Boolean))
      ).join(", ");
      return {
        "Trip Number": t.tripNo,
        "Created Date": new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(new Date(t.createdAt)),
        "Plant": plantCodes || "-",
        "Status": t.status,
        "Vehicle Number": t.vehicle?.vehicleNumber || t.pickupVehicleNo || "-",
        "Allocation Mode": t.allocationMode || (t.paymentBasis === "PICKUP" ? "PICKUP" : t.paymentBasis === "ADHOC" ? "ADHOC" : "FLEET"),
        "Vehicle Type": t.vehicle?.vehicleType || t.pickupVehicleType || "-",
        "Driver Name": t.driver?.name || t.pickupDriverName || t.pickupPartyName || "-",
        "Driver Mobile": t.driver?.mobile || t.pickupDriverMobile || "-",
        "Route Corridor": t.route?.routeName || "-",
        "Cargo Requests": t.tripRequests.length,
        "Total Weight (KG)": Number(totalKg.toFixed(1)),
        "Total Volume (CBM)": Number(totalCbm.toFixed(3)),
        "Route Distance (KM)": planned,
        "Actual Distance (KM)": actual > 0 ? actual : "-",
        "Variance (KM)": variance !== null ? Number(variance.toFixed(1)) : "-",
        "Variance Reason": t.varianceReason || "-",
        "Total Trip Cost (Rs)": t.totalTripCost !== null && t.totalTripCost !== undefined ? Number(Number(t.totalTripCost).toFixed(2)) : "-",
      };
    });

  const handleExportTrips = (mode: "filtered" | "full") => {
    const source = mode === "filtered" ? filteredTrips : trips;
    const todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(new Date());
    downloadExcelSheet(
      buildTripExportRows(source),
      "DeliveryTrips",
      `STR_Delivery_Trips_${mode === "full" ? "FULL" : "FILTERED"}_${todayStr}.xlsx`
    );
  };

  // Real-time variance calculation in modal
  const modalPlannedKm = Number(selectedTrip?.plannedKm || 0);
  const modalActualKm = parseFloat(actualKmInput);
  const modalVariance = !isNaN(modalActualKm) ? modalActualKm - modalPlannedKm : null;

  return (
    <div data-fullscreen-root="true" className="space-y-2 w-full min-w-0 flex flex-col min-h-0 md:h-[calc(100vh-68px)] md:overflow-hidden">
      {/* Slim Top Bar: KPI Summary & Action Buttons in a Single Line */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-gray-200 shadow-2xs shrink-0">
        {/* Slim KPI Cards in one line */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {/* Total Trips */}
          <div className="min-w-[130px] xl:w-[185px] flex items-center justify-between gap-2 px-2.5 xl:px-3 py-1.5 rounded-lg bg-gray-50 border border-gray-200 shrink-0">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">
              Total Trips
            </span>
            <span className="text-sm font-bold text-gray-900 tabular-nums">
              {trips.length}
            </span>
          </div>

          {/* Allocated / Planning */}
          <div className="min-w-[140px] xl:w-[185px] flex items-center justify-between gap-2 px-2.5 xl:px-3 py-1.5 rounded-lg bg-indigo-50/70 border border-indigo-200/80 shrink-0">
            <span className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider whitespace-nowrap">
              <span className="hidden xl:inline">Allocated / Planning</span>
              <span className="xl:hidden">Allocated</span>
            </span>
            <span className="text-sm font-bold text-indigo-700 tabular-nums">
              {countAllocated}
            </span>
          </div>

          {/* Completed Trips */}
          <div className="min-w-[125px] xl:w-[185px] flex items-center justify-between gap-2 px-2.5 xl:px-3 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-200/80 shrink-0">
            <div className="flex items-center gap-1 min-w-0">
              <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider truncate">
                Completed
              </span>
            </div>
            <span className="text-sm font-bold text-emerald-600 tabular-nums">
              {countCompleted}
            </span>
          </div>
        </div>

        {/* Action Buttons: Export Excel and Combine Workbench on the same line */}
        <div className="flex items-center gap-2 shrink-0">
          <DualExcelExportButton
            onExportFiltered={() => handleExportTrips("filtered")}
            onExportFull={() => handleExportTrips("full")}
            filteredCount={filteredTrips.length}
            fullCount={trips.length}
            label="Export Excel"
          />

          <Link
            href="/allocations/fg/combine"
            title="Combine Workbench"
            className="h-8 inline-flex items-center gap-1.5 px-2.5 xl:px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">Combine Workbench</span>
            <span className="hidden sm:inline xl:hidden">Combine</span>
          </Link>
        </div>
      </div>

      {/* Filter Toolbar (Single Line) */}
      <div className="bg-white px-2.5 py-2 rounded-xl border border-gray-200 shadow-xs shrink-0">
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2">
          {/* Left: Search + Date + Plant + Reset */}
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 flex-1 min-w-0">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search trip, vehicle, driver, route..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-8 pl-8 pr-2.5 text-xs rounded-lg border border-gray-200 focus:outline-hidden focus:border-indigo-600 bg-gray-50/50"
              />
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Calendar className="w-3.5 h-3.5 text-gray-400 shrink-0 hidden xl:block" />
              <select
                value={dateRangeFilter}
                onChange={(e) => setDateRangeFilter(e.target.value)}
                className="h-8 text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 text-slate-700 font-medium focus:outline-hidden focus:ring-1 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="">All Dates</option>
                <option value="today">Today</option>
                <option value="this_week">This Week</option>
                <option value="last_week">Last Week</option>
                <option value="this_month">This Month</option>
                <option value="last_month">Last Month</option>
              </select>
            </div>

            {availablePlants.length > 0 && (
              <select
                value={plantFilter}
                onChange={(e) => setPlantFilter(e.target.value)}
                className="h-8 text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 text-slate-700 font-medium focus:outline-hidden focus:ring-1 focus:ring-indigo-500 cursor-pointer shrink-0"
              >
                <option value="">All Plants</option>
                {availablePlants.map((code) => (
                  <option key={code} value={code}>
                    Plant {code}
                  </option>
                ))}
              </select>
            )}

            {hasActiveFilters && (
              <button
                onClick={resetFilters}
                className="h-8 text-rose-600 hover:text-rose-700 text-xs font-bold px-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                title="Reset all filters"
              >
                <RotateCcw className="w-3 h-3" />
                <span className="hidden xl:inline">Reset</span>
              </button>
            )}
          </div>

          {/* Right: Status Tabs + Count */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors shrink-0 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                  statusFilter === tab.id
                    ? "bg-indigo-600 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full tabular-nums ${
                    statusFilter === tab.id
                      ? "bg-white/20 text-white"
                      : "bg-gray-200 text-gray-700"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
            <span className="h-8 hidden xl:inline-flex items-center text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 rounded-lg border border-slate-200 whitespace-nowrap shrink-0">
              {filteredTrips.length}/{trips.length}
            </span>
          </div>
        </div>
      </div>

      {/* Trips Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden flex flex-col min-h-0 flex-1">
        <div className="overflow-x-auto overflow-y-auto flex-1 min-h-0 scrollbar-table-horizontal">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-slate-100 text-gray-700 font-bold uppercase text-[10px] tracking-wider border-b border-gray-200 sticky top-0 z-20 shadow-xs">
              <tr>
                <th className="py-2.5 px-3 w-36 whitespace-nowrap">Trip Number</th>
                <th className="py-2.5 px-3 w-24 whitespace-nowrap">Date</th>
                <th className="py-2.5 px-3 w-28 text-center whitespace-nowrap">Status</th>
                <th className="py-2.5 px-3 w-36 whitespace-nowrap">Vehicle</th>
                <th className="py-2.5 px-3 w-40 whitespace-nowrap">Driver</th>
                <th className="py-2.5 px-3 min-w-[240px]">Route Corridor</th>
                <th className="py-2.5 px-3 w-28 text-center whitespace-nowrap">Requests</th>
                <th className="py-2.5 px-3 w-28 text-right whitespace-nowrap">Route (KM)</th>
                <th className="py-2.5 px-3 w-32 text-right whitespace-nowrap">Actual (KM)</th>
                <th className="py-2.5 px-3 w-36 text-right pr-4 whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visibleTrips.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-gray-400">
                    No trips match the selected criteria.
                  </td>
                </tr>
              ) : (
                visibleTrips.map((t) => {
                  const totalBoxes = t.tripRequests.reduce(
                    (sum, tr) => sum + (Number(tr.request.boxCount) || 0),
                    0
                  );

                  const plannedKmVal = Number(t.plannedKm || 0);
                  const hasActualKm = Number(t.actualKm) > 0;
                  const actualKmVal = Number(t.actualKm || 0);
                  const varianceVal = hasActualKm ? actualKmVal - plannedKmVal : null;

                  return (
                    <tr key={t.id} className="hover:bg-gray-50/80 transition-colors">
                      {/* Trip Number */}
                      <td className="py-2.5 px-3 w-36 whitespace-nowrap">
                        <Link
                          href={`/trips/${t.id}`}
                          className="font-bold text-xs text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-600 hover:text-white px-2 py-0.5 rounded-lg tracking-tight inline-flex items-center gap-1 transition-colors cursor-pointer group shadow-2xs"
                          title={`View details for Trip #${t.tripNo}`}
                        >
                          <span>{t.tripNo}</span>
                          <Eye className="w-3 h-3 opacity-50 group-hover:opacity-100 transition-opacity" />
                        </Link>
                      </td>

                      {/* Date (Separate dedicated column) */}
                      <td className="py-2.5 px-3 w-24 text-xs text-gray-600 font-medium tabular-nums whitespace-nowrap">
                        {new Date(t.createdAt).toLocaleDateString("en-GB")}
                      </td>

                      {/* Status */}
                      <td className="py-2.5 px-3 w-28 text-center whitespace-nowrap">
                        <StatusBadge status={t.status} />
                      </td>

                      {/* Vehicle */}
                      <td className="py-2.5 px-3 w-36 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 font-bold text-gray-900 text-xs">
                          <Truck className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span>{t.vehicle?.vehicleNumber || t.pickupVehicleNo || "Unassigned"}</span>
                          {(t.allocationMode === "PICKUP" || t.paymentBasis === "PICKUP") && (
                            <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                              PICKUP
                            </span>
                          )}
                          {(t.vehicle?.vehicleType || t.pickupVehicleType) && (
                            <span className="text-[10px] font-normal text-gray-500">
                              ({t.vehicle?.vehicleType || t.pickupVehicleType})
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Driver */}
                      <td className="py-2.5 px-3 w-40 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-gray-800 text-xs">
                          <User className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span className="font-medium">{t.driver?.name || t.pickupDriverName || t.pickupPartyName || "Unassigned"}</span>
                          {(t.driver?.mobile || t.pickupDriverMobile) && (
                            <span className="text-[11px] text-gray-400 tabular-nums">
                              · {t.driver?.mobile || t.pickupDriverMobile}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Route Corridor (Expands to absorb spare table space) */}
                      <td className="py-2.5 px-3 min-w-[240px]">
                        <span
                          className="truncate font-medium text-gray-800 text-xs block"
                          title={t.route?.routeName || "Consolidated Multi-Stop Corridor"}
                        >
                          {t.route?.routeName || "Consolidated Multi-Stop Corridor"}
                        </span>
                      </td>

                      {/* Requests Cargo */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 tabular-nums">
                          {t.tripRequests.length} cargo
                        </span>
                        {totalBoxes > 0 && (
                          <span className="ml-1.5 text-[11px] text-gray-500 tabular-nums">
                            ({totalBoxes} bxs)
                          </span>
                        )}
                      </td>

                      {/* Route Distance (KM) */}
                      <td className="py-2.5 px-3 text-right text-xs text-gray-700 font-medium tabular-nums whitespace-nowrap">
                        {t.allocationMode === "PICKUP" || t.paymentBasis === "PICKUP"
                          ? <span className="text-slate-400">—</span>
                          : `${formatNumber(plannedKmVal, 1)} KM`}
                      </td>

                      {/* Actual Distance (KM) */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums">
                        {t.allocationMode === "PICKUP" || t.paymentBasis === "PICKUP" ? (
                          <span className="text-[11px] text-emerald-700 font-semibold">
                            — (Pickup)
                          </span>
                        ) : hasActualKm ? (
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            <span className="font-bold text-slate-900 text-xs">
                              {formatNumber(actualKmVal, 1)} KM
                            </span>
                            {varianceVal !== null && (
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                                  varianceVal > 10
                                    ? "bg-amber-100 text-amber-800 border border-amber-300"
                                    : varianceVal >= 0
                                    ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                    : "bg-blue-100 text-blue-800 border border-blue-300"
                                }`}
                                title={t.varianceReason ? `Reason: ${t.varianceReason}` : "Variance (Actual - Route)"}
                              >
                                {varianceVal >= 0 ? `+${varianceVal.toFixed(1)}` : varianceVal.toFixed(1)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">
                            — (Route)
                          </span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="py-2.5 px-3 w-36 text-right whitespace-nowrap pr-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Enter / Edit Actual KM Button (hidden for External Pickup) */}
                          {canEnterOdometer && t.status !== "CANCELLED" && t.allocationMode !== "PICKUP" && t.paymentBasis !== "PICKUP" && (
                            <button
                              type="button"
                              onClick={() => openKmModal(t)}
                              className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border transition-all shadow-2xs cursor-pointer ${
                                hasActualKm
                                  ? "bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200"
                                  : "bg-indigo-50 hover:bg-indigo-100 text-indigo-600 border-indigo-200"
                              }`}
                              title={hasActualKm ? "Edit Actual KM" : "Enter Actual KM"}
                            >
                              <Gauge className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {/* View Trip Details Icon Button */}
                          <Link
                            href={`/trips/${t.id}`}
                            className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 border border-slate-200 transition-all shadow-2xs cursor-pointer"
                            title="View Trip Details & Manifest"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Link>

                          {/* Reopen Completed Trip Button (Hidden if day-limit expired or month-locked) */}
                          {canReopenTrip &&
                            t.status === "COMPLETED" &&
                            !getTripReopenBlockReason(t as any, tripLockConfig) && (
                              <button
                                type="button"
                                onClick={() => openReopenModal(t)}
                                className="inline-flex items-center justify-center w-7 h-7 rounded-lg transition-all shadow-2xs cursor-pointer bg-rose-50 hover:bg-rose-100 text-rose-600 hover:text-rose-700 border border-rose-200"
                                title="Reopen Trip back to ASSIGNED (Allows adding more requests or cargo in Combine Workbench)"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}

                          {/* Completed Indicator */}
                          {["COMPLETED", "RECONCILED", "FINALIZED", "CLOSED"].includes(t.status) && (
                            <span
                              className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200"
                              title="Trip Completed & Verified"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          totalItems={pagination.totalItems}
          pageSize={pagination.pageSize}
          onPageChange={pagination.setCurrentPage}
          onPageSizeChange={pagination.setPageSize}
          itemLabel="trips"
        />
      </div>

      {/* Modal: Record Actual KM */}
      {kmModalOpen && selectedTrip && (
        <div className="fixed inset-0 !mt-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-md overflow-hidden">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gauge className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="font-bold text-sm tracking-tight">
                    Actual Distance (KM) — {selectedTrip.tripNo}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Overrides Route KM in Reports &amp; Analytics when entered
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setKmModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveKm} className="p-4 space-y-3.5 text-xs">
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-1.5">
                <div className="flex justify-between items-center text-gray-700">
                  <span className="text-gray-500 font-medium">Vehicle:</span>
                  <span className="font-bold text-gray-900">{selectedTrip.vehicle?.vehicleNumber || "-"}</span>
                </div>
                <div className="flex justify-between items-center text-gray-700">
                  <span className="text-gray-500 font-medium">Route:</span>
                  <span className="font-semibold text-gray-800 truncate max-w-[230px]">
                    {selectedTrip.route?.routeName || "-"}
                  </span>
                </div>
                <div className="flex justify-between items-center text-gray-700 pt-1 border-t border-gray-200">
                  <span className="text-gray-500 font-medium">Route Planned Distance:</span>
                  <span className="font-bold text-indigo-700 tabular-nums">
                    {formatNumber(modalPlannedKm, 1)} KM
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  Actual Distance Driven (KM) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  placeholder="Enter actual KM (e.g. 46.5)"
                  value={actualKmInput}
                  onChange={(e) => setActualKmInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-bold tabular-nums focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                />
              </div>

              {modalVariance !== null && (
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="font-medium text-slate-600">Variance (Actual − Route):</span>
                  <span className={`font-bold tabular-nums ${modalVariance > 10 ? "text-amber-700" : modalVariance >= 0 ? "text-emerald-700" : "text-blue-700"}`}>
                    {modalVariance >= 0 ? `+${modalVariance.toFixed(1)}` : modalVariance.toFixed(1)} KM
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Variance Reason (Optional)
                </label>
                <select
                  value={varianceReasonPreset}
                  onChange={(e) => setVarianceReasonPreset(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-medium bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  <option value="Within Tolerance / Normal">Within Tolerance / Normal</option>
                  <option value="Driver Home Travel (Approved)">Driver Home Travel (Approved)</option>
                  <option value="Fuel Station Detour">Fuel Station Detour</option>
                  <option value="Traffic / Highway Detour">Traffic / Highway Detour</option>
                  <option value="Customer Bay Repositioning">Customer Bay Repositioning</option>
                  <option value="Other">Other (Specify)</option>
                </select>
                {varianceReasonPreset === "Other" && (
                  <input
                    type="text"
                    value={varianceReasonCustom}
                    onChange={(e) => setVarianceReasonCustom(e.target.value)}
                    placeholder="Enter custom reason..."
                    className="mt-2 w-full px-3 py-2 rounded-xl border border-gray-300 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                )}
              </div>

              {kmError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{kmError}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
                {selectedTrip.actualKm ? (
                  <button
                    type="button"
                    onClick={handleClearKm}
                    disabled={savingKm}
                    className="px-3 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 font-semibold cursor-pointer"
                  >
                    Clear (Use Route KM)
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setKmModalOpen(false)}
                    disabled={savingKm}
                    className="px-3.5 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingKm}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {savingKm ? "Saving..." : "Save Actual KM"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Reopen Completed Trip (COMPLETED -> ASSIGNED) */}
      {reopenModalOpen && selectedTripForReopen && (
        <div className="fixed inset-0 !mt-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-2xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 bg-gradient-to-r from-rose-900 to-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-500/20 border border-rose-400/30 flex items-center justify-center text-rose-300">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm tracking-tight flex items-center gap-2">
                    Reopen Trip — {selectedTripForReopen.tripNo}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Step Back: COMPLETED &rarr; ASSIGNED
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReopenModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleReopenTrip} className="p-4 space-y-3.5 text-xs">
              {/* Trip Metadata Box */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5 text-slate-700">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">
                    Trip #{selectedTripForReopen.tripNo}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-semibold text-[10px]">
                    Current: COMPLETED
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                  <div>
                    <span className="text-slate-400">Vehicle:</span>{" "}
                    <span className="font-medium text-slate-800">
                      {selectedTripForReopen.vehicle?.vehicleNumber || "None"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Driver:</span>{" "}
                    <span className="font-medium text-slate-800">
                      {selectedTripForReopen.driver?.name || "None"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Linked Requests:</span>{" "}
                    <span className="font-medium text-slate-800">
                      {selectedTripForReopen.tripRequests?.length || 0} order(s)
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Planned KM:</span>{" "}
                    <span className="font-medium text-slate-800">
                      {selectedTripForReopen.plannedKm ? `${selectedTripForReopen.plannedKm} km` : "N/A"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Informational Callout */}
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-[11px] leading-relaxed space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  What happens when you reopen:
                </p>
                <ul className="list-disc list-inside space-y-0.5 text-amber-800 pl-1">
                  <li>Status changes back to <strong>ASSIGNED</strong> (Trip is NOT deleted).</li>
                  <li>Linked requests return to <strong>ALLOCATED</strong>.</li>
                  <li>Trip immediately reopens in Combine Workbench to attach more requests/cargo.</li>
                  <li>Once updated, click &apos;Quick Dispatch Complete&apos; to finish the trip again.</li>
                </ul>
              </div>

              {/* Reason Input */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Reason for Reopening <span className="text-rose-600">*</span>
                </label>
                <textarea
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  placeholder="e.g. Need to allocate 2 additional urgent customer return orders to this manifest before ERP settlement..."
                  rows={3}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none resize-none"
                />
                <span className="text-[10px] text-slate-400">
                  Minimum 5 characters. This explanation will be permanently recorded in enterprise audit logs.
                </span>
              </div>

              {/* Error Alert */}
              {reopenError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{reopenError}</span>
                </div>
              )}

              {/* Warnings Alert */}
              {reopenWarnings.length > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
                  <p className="font-bold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    Fleet Notice:
                  </p>
                  {reopenWarnings.map((w, idx) => (
                    <p key={idx} className="text-[11px]">&bull; {w}</p>
                  ))}
                </div>
              )}

              {/* Success Alert */}
              {reopenSuccess && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{reopenSuccess}</span>
                </div>
              )}

              {/* Modal Actions */}
              <div className="pt-2 border-t border-gray-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReopenModalOpen(false)}
                  disabled={reopeningTrip}
                  className="h-8 px-3 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reopeningTrip || reopenReason.trim().length < 5}
                  className="h-8 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${reopeningTrip ? "animate-spin" : ""}`} />
                  <span>{reopeningTrip ? "Reopening..." : "Confirm Reopen to ASSIGNED"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
