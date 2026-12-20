"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Combine,
  Search,
  RotateCcw,
  FileSpreadsheet,
  PlusCircle,
  Eye,
  CheckCircle2,
  Trash2,
  Truck,
  RotateCcw as UndoIcon,
  KeyRound,
  FileCheck2,
  AlertCircle,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TablePagination, usePagination } from "@/components/ui/TablePagination";

interface CombineTripsRegistryClientProps {
  initialTrips?: any[];
  vehicles?: any[];
  drivers?: any[];
  routes?: any[];
}

export function CombineTripsRegistryClient({
  initialTrips = [],
  vehicles = [],
  drivers = [],
  routes = [],
}: CombineTripsRegistryClientProps) {
  const router = useRouter();

  // Filters State (default to All Statuses and All Dates to display imported trips)
  const [search, setSearch] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("pending");
  const [selectedDateRange, setSelectedDateRange] = useState("");

  // Active Trips List State (allows instant in-memory updates)
  const [tripsList, setTripsList] = useState(initialTrips);
  React.useEffect(() => {
    setTripsList(initialTrips);
  }, [initialTrips]);

  // Complete Trip Confirmation Modal State
  const [completeModalTrip, setCompleteModalTrip] = useState<any | null>(null);
  const [isCompleting, setIsCompleting] = useState(false);
  const [toastMessage, setToastMessage] = useState("");

  // Selection for Excel export
  const [selectedTripIds, setSelectedTripIds] = useState<number[]>([]);

  // Create Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createFleetMode, setCreateFleetMode] = useState<"COMMERCIAL" | "ADHOC">("COMMERCIAL");
  const [createAgreedCost, setCreateAgreedCost] = useState<string>("");
  const [modalVehicleId, setModalVehicleId] = useState("");
  const [modalDriverId, setModalDriverId] = useState("");
  const [modalRemarks, setModalRemarks] = useState("");
  const [submittingCreate, setSubmittingCreate] = useState(false);

  // Date Filtering Logic
  const filterByDate = (dateStr: string | Date, range: string): boolean => {
    if (!range || range === "all") return true;
    const reqDate = new Date(dateStr);
    if (isNaN(reqDate.getTime())) return true;
    const now = new Date();

    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    if (range === "today") {
      return reqDate >= todayStart && reqDate <= todayEnd;
    }

    const dayOfWeek = now.getDay() || 7; // Mon = 1, Sun = 7
    const thisWeekStart = new Date(now);
    thisWeekStart.setDate(now.getDate() - dayOfWeek + 1);
    thisWeekStart.setHours(0, 0, 0, 0);

    const thisWeekEnd = new Date(thisWeekStart);
    thisWeekEnd.setDate(thisWeekStart.getDate() + 7);
    thisWeekEnd.setMilliseconds(-1);

    if (range === "this_week") {
      return reqDate >= thisWeekStart && reqDate <= thisWeekEnd;
    }

    const lastWeekStart = new Date(thisWeekStart);
    lastWeekStart.setDate(lastWeekStart.getDate() - 7);
    const lastWeekEnd = new Date(thisWeekStart);
    lastWeekEnd.setMilliseconds(-1);

    if (range === "last_week") {
      return reqDate >= lastWeekStart && reqDate <= lastWeekEnd;
    }

    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const thisMonthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    if (range === "this_month") {
      return reqDate >= thisMonthStart && reqDate <= thisMonthEnd;
    }

    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    if (range === "last_month") {
      return reqDate >= lastMonthStart && reqDate <= lastMonthEnd;
    }

    const thisYearStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
    const thisYearEnd = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
    if (range === "this_year") {
      return reqDate >= thisYearStart && reqDate <= thisYearEnd;
    }

    return true;
  };

  // Filtered Trips
  const filteredTrips = useMemo(() => {
    return tripsList.filter((t) => {
      // 1. Search Query
      if (search.trim()) {
        const q = search.toLowerCase();
        const tripNo = (t.tripNo || "").toLowerCase();
        const routeName = (t.route?.routeName || t.route?.routeCode || "Custom Route").toLowerCase();
        const veh = (t.vehicle?.vehicleNumber || "").toLowerCase();
        const driver = (t.driver?.name || "").toLowerCase();

        if (
          !tripNo.includes(q) &&
          !routeName.includes(q) &&
          !veh.includes(q) &&
          !driver.includes(q)
        ) {
          return false;
        }
      }

      // 2. Status Filter
      if (selectedStatus) {
        const tripStatus = (t.status || "").toUpperCase();
        if (selectedStatus === "pending") {
          if (["COMPLETED", "CANCELLED", "RECONCILED", "FINALIZED", "CLOSED"].includes(tripStatus)) return false;
        } else if (selectedStatus === "completed") {
          if (!["COMPLETED", "RECONCILED", "FINALIZED", "CLOSED"].includes(tripStatus)) return false;
        }
      }

      // 3. Date Range Filter
      if (selectedDateRange) {
        if (!filterByDate(t.createdAt, selectedDateRange)) {
          return false;
        }
      }

      return true;
    });
  }, [tripsList, search, selectedStatus, selectedDateRange]);

  const hasActiveFilters =
    search !== "" || selectedStatus !== "pending" || selectedDateRange !== "";

  const resetFilters = () => {
    setSearch("");
    setSelectedStatus("pending");
    setSelectedDateRange("");
  };

  const pagination = usePagination(filteredTrips, 200, "combine_allocations");
  const visibleTrips = pagination.paginatedItems;

  // Excel Export
  const handleExportExcel = async () => {
    const XLSX = await import("xlsx");
    const targetData =
      selectedTripIds.length > 0
        ? filteredTrips.filter((t) => selectedTripIds.includes(t.id))
        : filteredTrips;

    const rows = targetData.map((t) => {
      const requestsCount = t.tripRequests?.length || 0;
      const totalBoxes = t.tripRequests?.reduce((s: number, tr: any) => s + (tr.request?.boxCount || 0), 0) || 0;
      const totalKg = t.tripRequests?.reduce((s: number, tr: any) => s + (Number(tr.request?.requiredKg) || 0), 0) || 0;
      const totalCbm = t.tripRequests?.reduce((s: number, tr: any) => s + (Number(tr.request?.requiredCbm) || 0), 0) || 0;
      const maxKg = Number(t.vehicle?.maxPayloadKg) || 0;
      const maxCbm = Number(t.vehicle?.maxVolumeCbm) || 20;
      const utilPct = maxCbm > 0 ? Math.min(100, Math.round((totalCbm / maxCbm) * 100)) : 0;

      return {
        "Allocation No": t.tripNo,
        "Date": new Date(t.createdAt).toISOString().slice(0, 10),
        "Time": new Date(t.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        "Route": t.route?.routeName || "Custom Corridor Route",
        "KM": Number(t.plannedKm || 0),
        "Vehicle": t.vehicle?.vehicleNumber || "-",
        "Driver": t.driver?.name || "-",
        "Requests": requestsCount,
        "Boxes": totalBoxes,
        "Load (KG)": totalKg,
        "Max (KG)": maxKg,
        "Load (CBM)": totalCbm,
        "Max (CBM)": maxCbm,
        "Util %": `${utilPct}%`,
        "Status": t.status,
      };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "CombineTrips");
    XLSX.writeFile(wb, `STR_Combine_Trips_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };


  // Reverse / Discard Trip
  
  const handleConfirmComplete = async () => {
    if (!completeModalTrip) return;
    setIsCompleting(true);
    try {
      const res = await fetch(`/api/trips/${completeModalTrip.id}/complete`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTripsList((prev) =>
          prev.map((t) => (t.id === completeModalTrip.id ? { ...t, status: "COMPLETED" } : t))
        );
        setToastMessage(`Trip #${completeModalTrip.tripNo} marked as COMPLETED. Fleet released to AVAILABLE.`);
        setCompleteModalTrip(null);
        setTimeout(() => setToastMessage(""), 5000);
        router.refresh();
      } else {
        alert(data.message || "Failed to complete trip.");
      }
    } catch (err: any) {
      alert(err.message || "Network error.");
    } finally {
      setIsCompleting(false);
    }
  };

  const handleReverseTrip = async (tripId: number, tripNo: string) => {
    if (
      !confirm(
        `Are you sure you want to REVERSE Trip ${tripNo}? All linked requests will be reverted to SUBMITTED status and vehicle/driver will be released.`
      )
    ) {
      return;
    }

    try {
      const res = await fetch("/api/allocations/combine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reverse", tripId }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        router.refresh();
      } else {
        alert(data.error || data.message || "Failed to reverse trip.");
      }
    } catch (e: any) {
      alert(e.message || "Operation failed.");
    }
  };

  // Open Create Modal
  const openCreateModal = () => {
    setCreateFleetMode("COMMERCIAL");
    setCreateAgreedCost("");
    setModalVehicleId("");
    setModalDriverId("");
    setModalRemarks("");
    setCreateModalOpen(true);
  };

  // Handle vehicle change with auto-driver selection
  const handleVehicleChange = (vId: string) => {
    setModalVehicleId(vId);
    if (vId) {
      const veh = vehicles.find((v: any) => String(v.id) === String(vId));
      const linked = (veh?.drivers && veh.drivers[0]) || drivers.find((d: any) => Number(d.linkedVehicleId) === Number(vId));
      if (linked && linked.status === "AVAILABLE") {
        setModalDriverId(String(linked.id));
      } else {
        setModalDriverId("");
      }
    } else {
      setModalDriverId("");
    }
  };

  const isDriverAutoSelected = useMemo(() => {
    if (!modalVehicleId || !modalDriverId) return false;
    const veh = vehicles.find((v: any) => String(v.id) === String(modalVehicleId));
    const linked = (veh?.drivers && veh.drivers[0]) || drivers.find((d: any) => Number(d.linkedVehicleId) === Number(modalVehicleId));
    return linked ? String(linked.id) === String(modalDriverId) : false;
  }, [modalVehicleId, modalDriverId, drivers, vehicles]);

  // Create Empty Trip
  const handleCreateCombine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalVehicleId || !modalDriverId) {
      alert("Please select vehicle and driver.");
      return;
    }

    if (createFleetMode === "ADHOC") {
      if (!createAgreedCost || Number(createAgreedCost) <= 0) {
        alert("Please enter a valid Agreed Hire Cost (LKR) for this outside / ad-hoc vehicle.");
        return;
      }
    }

    setSubmittingCreate(true);
    try {
      const res = await fetch("/api/allocations/combine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create-empty",
          vehicleId: modalVehicleId,
          driverId: modalDriverId,
          adminRemarks: modalRemarks,
          agreedCost: createFleetMode === "ADHOC" ? Number(createAgreedCost) : undefined,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.trip?.id) {
        setCreateModalOpen(false);
        router.push(`/allocations/fg/combine/${json.trip.id}`);
      } else {
        alert(json.message || "Failed to create combine trip.");
      }
    } catch (err: any) {
      alert(err.message || "Network error.");
    } finally {
      setSubmittingCreate(false);
    }
  };

  return (
    <div data-fullscreen-root="true" className="flex flex-col space-y-2 w-full min-h-0 md:h-[calc(100vh-68px)] md:overflow-hidden">
      {/* Top Toolbar */}
      <div className="bg-white rounded-xl shadow-2xs border border-slate-200 p-2 sm:p-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 flex-1 min-w-0">
          {/* Search Box */}
          <div className="relative w-full sm:w-52 md:w-56">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Trip No, Route, Vehicle..."
              className="w-full h-8 pl-8 pr-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
            />
          </div>

          {/* Filter Dropdowns Grid on mobile, flex on desktop */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 w-full sm:w-auto">
            {/* Status Filter */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="h-8 text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending (Assigned/Started)</option>
              <option value="completed">Completed</option>
            </select>

            {/* Date Range Filter */}
            <select
              value={selectedDateRange}
              onChange={(e) => setSelectedDateRange(e.target.value)}
              className="h-8 text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">All Dates</option>
              <option value="today">Today</option>
              <option value="this_week">This Week</option>
              <option value="last_week">Last Week</option>
              <option value="this_month">This Month</option>
              <option value="last_month">Last Month</option>
              <option value="this_year">This Year</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              onClick={resetFilters}
              className="h-8 text-rose-600 hover:text-rose-700 text-xs font-bold px-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 flex items-center gap-1 transition-colors cursor-pointer"
              title="Reset all filters"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 shrink-0 justify-end w-full sm:w-auto pt-1 sm:pt-0">
          <span className="h-8 inline-flex items-center text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 rounded-lg border border-slate-200 whitespace-nowrap">
            <span className="hidden xs:inline">Total:&nbsp;</span>{filteredTrips.length}<span className="hidden xs:inline">&nbsp;Allocations</span><span className="xs:hidden">&nbsp;Allocs</span>
          </span>

          <button
            type="button"
            onClick={handleExportExcel}
            className="h-8 inline-flex items-center gap-1 px-2 sm:px-2.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
            title="Export to Excel"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xs:inline">Create Combine Trip</span>
            <span className="xs:hidden">New Combine</span>
          </button>
        </div>
      </div>

      {/* Sticky Table Container */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xs overflow-hidden flex flex-col flex-1 min-h-0">
        <div className="overflow-auto flex-1 min-h-0 scrollbar-thin">
          <table className="w-full text-left border-collapse min-w-max">
            <thead className="sticky top-0 z-20 shadow-xs bg-slate-200 border-b border-slate-300">
              <tr className="text-[10.5px] uppercase tracking-wider text-slate-800 font-bold">
                <th className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-300 min-w-[125px]">ALLOCATION NO</th>
                <th className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-300">DATE</th>
                <th className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-300">TIME</th>
                <th className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-300 min-w-[360px] max-w-[520px]">ROUTE</th>
                <th className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-300 text-right">KM</th>
                <th className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-300 min-w-[120px]">VEHICLE</th>
                <th className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-300 min-w-[140px]">DRIVER</th>
                <th className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-300 text-center">REQUESTS</th>
                <th className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-300 text-center">BOXES</th>
                <th className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-300 text-right">LOAD (KG)</th>
                <th className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-300 text-right">MAX (KG)</th>
                <th className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-300 text-right">LOAD (CBM)</th>
                <th className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-300 text-right">MAX (CBM)</th>
                <th className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-300 text-center">UTIL %</th>
                <th className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-300">STATUS</th>
                <th className="px-2.5 py-1.5 pr-3 text-right whitespace-nowrap">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[11px]">
              {filteredTrips.length === 0 ? (
                <tr>
                  <td colSpan={16} className="py-12 text-center text-slate-400">
                    <p className="font-semibold text-slate-600">No combine trips found.</p>
                    <p className="text-[11px] text-slate-400 mt-1">Create a new combine trip to group cargo requests.</p>
                  </td>
                </tr>
              ) : (
                visibleTrips.map((trip) => {
                  const reqCount = trip.tripRequests?.length || 0;
                  const totalBoxes = trip.tripRequests?.reduce(
                    (s: number, tr: any) => s + (tr.request?.boxCount || 0),
                    0
                  ) || 0;
                  const totalKg = trip.tripRequests?.reduce(
                    (s: number, tr: any) => s + (Number(tr.request?.requiredKg) || 0),
                    0
                  ) || 0;
                  const totalCbm = trip.tripRequests?.reduce(
                    (s: number, tr: any) => s + (Number(tr.request?.requiredCbm) || 0),
                    0
                  ) || 0;

                  const maxKg = Number(trip.vehicle?.maxPayloadKg) || 0;
                  const maxCbm = Number(trip.vehicle?.maxVolumeCbm) || 20;
                  const utilPct = maxCbm > 0 ? Math.min(100, Math.round((totalCbm / maxCbm) * 100)) : 0;

                  const utilBadgeClass =
                    utilPct > 90
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : utilPct >= 50
                      ? "bg-blue-50 text-blue-700 border-blue-200"
                      : "bg-slate-100 text-slate-700 border-slate-200";

                  const km = Number(trip.plannedKm || 0);

                  return (
                    <tr
                      key={trip.id}
                      onClick={() => router.push(`/allocations/fg/combine/${trip.id}`)}
                      className="hover:bg-slate-50/80 transition-colors border-b border-slate-100 cursor-pointer"
                    >
                      {/* Allocation No */}
                      <td className="px-2.5 py-1.5 font-bold text-blue-600 border-r border-slate-100 whitespace-nowrap min-w-[125px]">
                        <Link
                          href={`/allocations/fg/combine/${trip.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:underline"
                        >
                          {trip.tripNo}
                        </Link>
                      </td>

                      {/* Date */}
                      <td className="px-2.5 py-1.5 tabular-nums text-slate-700 whitespace-nowrap border-r border-slate-100">
                        {new Date(trip.createdAt).toISOString().slice(0, 10)}
                      </td>

                      {/* Time */}
                      <td className="px-2.5 py-1.5 tabular-nums text-slate-500 whitespace-nowrap border-r border-slate-100 text-[10.5px]">
                        {new Date(trip.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </td>

                      {/* Route */}
                      <td
                        className="px-2.5 py-1.5 font-medium text-slate-800 border-r border-slate-100 min-w-[360px] max-w-[520px] truncate"
                        title={trip.route?.routeName || "Custom Route"}
                      >
                        <span className="font-semibold text-slate-800">
                          {trip.route?.routeName || "Custom Route"}
                        </span>
                      </td>

                      {/* KM */}
                      <td className="px-2.5 py-1.5 text-right tabular-nums font-semibold text-slate-700 border-r border-slate-100 whitespace-nowrap">
                        {trip.allocationMode === "PICKUP" || trip.paymentBasis === "PICKUP"
                          ? <span className="text-emerald-700 text-[10.5px]">— (Pickup)</span>
                          : km > 0 ? `${km.toFixed(1)} km` : "-"}
                      </td>

                      {/* Vehicle */}
                      <td className="px-2.5 py-1.5 font-medium text-slate-800 whitespace-nowrap border-r border-slate-100 min-w-[120px] truncate" title={trip.vehicle?.vehicleNumber || trip.pickupVehicleNo || ""}>
                        <span>{trip.vehicle?.vehicleNumber || trip.pickupVehicleNo || "-"}</span>
                        {(trip.allocationMode === "PICKUP" || trip.paymentBasis === "PICKUP") && (
                          <span className="ml-1.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            PICKUP
                          </span>
                        )}
                      </td>

                      {/* Driver */}
                      <td className="px-2.5 py-1.5 font-medium text-slate-800 whitespace-nowrap border-r border-slate-100 min-w-[140px] truncate" title={trip.driver?.name || trip.pickupDriverName || trip.pickupPartyName || ""}>
                        {trip.driver?.name || trip.pickupDriverName || trip.pickupPartyName || "-"}
                      </td>

                      {/* Requests Count */}
                      <td className="px-2.5 py-1.5 font-bold text-center border-r border-slate-100 whitespace-nowrap">
                        <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200 text-xs tabular-nums font-semibold">
                          {reqCount}
                        </span>
                      </td>

                      {/* Boxes */}
                      <td className="px-2.5 py-1.5 font-semibold text-center border-r border-slate-100 whitespace-nowrap text-slate-700 tabular-nums">
                        {totalBoxes > 0 ? totalBoxes : "-"}
                      </td>

                      {/* Load (KG) */}
                      <td className="px-2.5 py-1.5 text-right tabular-nums font-semibold text-slate-800 border-r border-slate-100 whitespace-nowrap">
                        {totalKg > 0 ? totalKg.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : "-"}
                      </td>

                      {/* Max (KG) */}
                      <td className="px-2.5 py-1.5 text-right tabular-nums text-slate-500 border-r border-slate-100 whitespace-nowrap font-medium">
                        {maxKg > 0 ? maxKg.toLocaleString() : "-"}
                      </td>

                      {/* Load (CBM) */}
                      <td className="px-2.5 py-1.5 text-right tabular-nums font-semibold text-slate-800 border-r border-slate-100 whitespace-nowrap">
                        {totalCbm > 0 ? totalCbm.toFixed(3) : "-"}
                      </td>

                      {/* Max (CBM) */}
                      <td className="px-2.5 py-1.5 text-right tabular-nums text-slate-500 border-r border-slate-100 whitespace-nowrap font-medium">
                        {maxCbm > 0 ? maxCbm.toFixed(1) : "-"}
                      </td>

                      {/* Util % */}
                      <td className="px-2.5 py-1.5 text-center border-r border-slate-100 whitespace-nowrap">
                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[9.5px] font-bold border ${utilBadgeClass}`}>
                          {utilPct}%
                        </span>
                      </td>

                      {/* Status */}
                      <td className="px-2.5 py-1.5 whitespace-nowrap border-r border-slate-100">
                        <StatusBadge status={trip.status} />
                      </td>

                      {/* Actions */}
                      <td
                        className="px-2.5 py-1.5 pr-3 whitespace-nowrap text-right font-medium"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end space-x-1.5">
                          {!["COMPLETED", "FINALIZED", "CLOSED", "CANCELLED"].includes(trip.status) ? (
                            <button
                              type="button"
                              onClick={() => setCompleteModalTrip(trip)}
                              className="text-emerald-600 hover:text-emerald-800 p-1 rounded-md hover:bg-emerald-50 transition-colors cursor-pointer"
                              title="⚡️ Complete Trip (Marks COMPLETED & Frees Fleet to AVAILABLE)"
                            >
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 font-bold" />
                            </button>
                          ) : (
                            <span
                              title={`Trip is ${trip.status} (Completed)`}
                              className="p-1 opacity-70 cursor-default inline-flex items-center"
                            >
                              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            </span>
                          )}

                          <Link
                            href={`/allocations/fg/combine/${trip.id}`}
                            className="text-blue-600 hover:text-blue-800 p-1 rounded hover:bg-blue-50 transition-colors"
                            title="Open Combine Workbench"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>

                          {["COMPLETED", "RECONCILED", "FINALIZED", "CLOSED", "DISPATCHED", "IN_TRANSIT"].includes(trip.status) && (
                            <Link
                              href="/trips"
                              className="text-emerald-600 hover:text-emerald-800 p-1 rounded hover:bg-emerald-50 transition-colors"
                              title="View Delivery Trips Registry & Log KM"
                            >
                              <FileCheck2 className="w-4 h-4" />
                            </Link>
                          )}

                          {trip.status === "ASSIGNED" && (
                            <button
                              type="button"
                              onClick={() => handleReverseTrip(trip.id, trip.tripNo)}
                              className="text-rose-600 hover:text-rose-800 p-1 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Reverse & Discard Trip"
                            >
                              <UndoIcon className="w-4 h-4" />
                            </button>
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

      {/* Create Combine Trip Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 !mt-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl max-h-[90vh] overflow-y-auto border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-100 bg-indigo-50/60 flex justify-between items-center">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold shadow-xs">
                  <Combine className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 tracking-tight">Create New Combine Trip</h3>
                  <p className="text-[11px] text-slate-500">
                    Initialize vehicle &amp; driver to start grouping requests
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleCreateCombine} className="p-6 space-y-4">
              {/* Fleet Mode Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Fleet Classification <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setCreateFleetMode("COMMERCIAL");
                      setModalVehicleId("");
                      setModalDriverId("");
                      setCreateAgreedCost("");
                    }}
                    className={`py-2 px-3 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      createFleetMode === "COMMERCIAL"
                        ? "bg-white text-indigo-700 shadow-xs border border-slate-200/80"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Commercial Fleet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreateFleetMode("ADHOC");
                      setModalVehicleId("");
                      setModalDriverId("");
                    }}
                    className={`py-2 px-3 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      createFleetMode === "ADHOC"
                        ? "bg-amber-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Combine className="w-3.5 h-3.5" />
                    <span>Outside / Ad-Hoc Hires</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {createFleetMode === "ADHOC" ? "Outside / Ad-Hoc Vehicle" : "Vehicle"} <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={modalVehicleId}
                    onChange={(e) => handleVehicleChange(e.target.value)}
                    className="w-full text-xs font-semibold bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    <option value="">-- Select {createFleetMode === "ADHOC" ? "Outside Vehicle" : "Vehicle"} --</option>
                    {(createFleetMode === "ADHOC"
                      ? vehicles.filter((v: any) => v.ownershipType === "ADHOC")
                      : vehicles.filter((v: any) => v.ownershipType !== "ADHOC")
                    ).map((v: any) => {
                      const isBusy = v.status && v.status !== "AVAILABLE";
                      return (
                        <option key={v.id} value={v.id} disabled={isBusy}>
                          {createFleetMode === "ADHOC"
                            ? `[${v.vehicleCategory || "Lorry"}] ${v.vehicleNumber} (${v.transporterName || "Outside Supplier"})${isBusy ? ` — [${v.status}]` : ""}`
                            : `${v.vehicleNumber} (${v.vehicleCategory || v.vehicleType})${isBusy ? ` — [${v.status}]` : ""}`}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      Driver <span className="text-rose-500">*</span>
                    </label>
                    {isDriverAutoSelected && (
                      <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        Auto-assigned
                      </span>
                    )}
                  </div>
                  <select
                    required
                    value={modalDriverId}
                    onChange={(e) => setModalDriverId(e.target.value)}
                    className="w-full text-xs font-semibold bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    <option value="">-- Select Driver --</option>
                    {(() => {
                      const veh = vehicles.find((v: any) => String(v.id) === String(modalVehicleId));
                      const linkedDriverId = veh?.drivers?.[0]?.id || drivers.find((d: any) => Number(d.linkedVehicleId) === Number(modalVehicleId))?.id;
                      const filteredDrivers = createFleetMode === "ADHOC"
                        ? drivers.filter((d: any) => d.driverType === "ADHOC" || d.id === linkedDriverId || (d.linkedVehicleId && Number(d.linkedVehicleId) === Number(modalVehicleId)))
                        : drivers.filter((d: any) => d.driverType !== "ADHOC" || d.id === linkedDriverId);
                      return filteredDrivers.map((d: any) => {
                        const isBusy = d.status && d.status !== "AVAILABLE";
                        return (
                          <option key={d.id} value={d.id}>
                            {d.name} {d.nic ? `(NIC: ${d.nic})` : ""} - {d.mobile || "N/A"}${isBusy ? ` — [${d.status}]` : ""}
                          </option>
                        );
                      });
                    })()}
                  </select>
                </div>
              </div>

              {/* Outside / Ad-Hoc Agreed Hire Cost */}
              {createFleetMode === "ADHOC" && (
                <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="block text-xs font-bold text-amber-950 mb-0.5">
                        Agreed Hire Cost (LKR) <span className="text-rose-500">*</span>
                      </label>
                      <p className="text-[11px] text-amber-700">
                        Fixed total hire cost for this outside trip
                      </p>
                    </div>
                    <div className="w-44">
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        required
                        value={createAgreedCost}
                        onChange={(e) => setCreateAgreedCost(e.target.value)}
                        placeholder="e.g. 15000"
                        className="w-full text-xs font-bold bg-white border border-amber-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 shadow-2xs"
                      />
                    </div>
                  </div>
                  <div className="text-[10.5px] text-amber-800 bg-amber-100/60 p-2 rounded-lg border border-amber-200/60 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span>Outside hire flat rate. Commercial contract and diesel rates will not apply.</span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Admin Remarks
                </label>
                <input
                  type="text"
                  value={modalRemarks}
                  onChange={(e) => setModalRemarks(e.target.value)}
                  placeholder="Optional notes for this combine trip..."
                  className="w-full text-xs bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium"
                />
              </div>

              <div className="pt-3 flex items-center justify-between border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCreate}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {submittingCreate ? "Creating..." : "Initialize Combine Trip"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Complete Confirmation Modal */}
      {completeModalTrip && (
        <div className="fixed inset-0 !mt-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md border border-slate-200 animate-in fade-in zoom-in-95 duration-150 overflow-hidden">
            <div className="px-5 py-4 bg-emerald-50/80 border-b border-emerald-100 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold shadow-xs">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  Complete Trip & Release Fleet
                </h3>
                <p className="text-[11px] text-emerald-800 font-semibold">
                  Trip No: {completeModalTrip.tripNo}
                </p>
              </div>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-600">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 space-y-1.5 font-medium">
                <div className="flex justify-between">
                  <span className="text-slate-400">Assigned Vehicle:</span>
                  <span className="font-bold text-slate-800">{completeModalTrip.vehicle?.vehicleNumber || "Unassigned"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Assigned Driver:</span>
                  <span className="font-bold text-slate-800">{completeModalTrip.driver?.name || "Unassigned"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Linked Requests:</span>
                  <span className="font-bold text-slate-800">{completeModalTrip.tripRequests?.length || 0} Requests</span>
                </div>
              </div>

              <p className="leading-relaxed text-slate-700">
                Are you sure you want to mark this trip as <strong>COMPLETED</strong>?
              </p>
              <ul className="list-disc list-inside text-[11px] text-slate-500 space-y-0.5">
                <li>Linked requests will be permanently locked against modifications.</li>
                <li>Assigned Vehicle & Driver will be immediately released to <strong>AVAILABLE</strong> for new dispatches.</li>
                <li>This trip will be immediately included in Final Reports &amp; Analytics.</li>
              </ul>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setCompleteModalTrip(null)}
                disabled={isCompleting}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmComplete}
                disabled={isCompleting}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isCompleting ? "Completing..." : "Confirm Complete (Release Fleet)"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Success Toast */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-2 bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-lg border border-emerald-500 text-xs font-bold transition-all animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

    </div>
  );
}
