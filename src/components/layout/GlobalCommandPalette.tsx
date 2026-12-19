"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  X,
  ArrowRight,
  LayoutDashboard,
  FileText,
  PlusCircle,
  Truck,
  Combine,
  FileSpreadsheet,
  BarChart3,
  Building2,
  Gauge,
  Repeat,
  ShieldCheck,
  Users,
  MapPin,
  Route,
  Database,
  Fuel,
  Settings,
  CalendarDays,
} from "lucide-react";
import { SessionUser } from "@/lib/auth";
import { can, hasFgAccess, hasShuttleAccess } from "@/lib/permission-utils";

interface QuickPage {
  name: string;
  section: string;
  href: string;
  keywords: string;
  icon: any;
  visible: boolean;
}

interface GlobalCommandPaletteProps {
  user: SessionUser | null;
  open: boolean;
  onClose: () => void;
}

export const GlobalCommandPalette: React.FC<GlobalCommandPaletteProps> = ({
  user,
  open,
  onClose,
}) => {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const allowFg = hasFgAccess(user);
  const allowShuttle = hasShuttleAccess(user);

  const pages = useMemo<QuickPage[]>(() => {
    const all: QuickPage[] = [
      { name: "Dashboard", section: "Overview", href: "/", keywords: "home executive kpi summary", icon: LayoutDashboard, visible: allowFg && can(user, "view_dashboard") },
      { name: "All Requests", section: "Requests", href: "/requests", keywords: "orders transport req", icon: FileText, visible: allowFg && can(user, "view_requests") },
      { name: "Create Request", section: "Requests", href: "/requests/create", keywords: "new order submit", icon: PlusCircle, visible: allowFg && can(user, "create_requests") },
      { name: "Single Allocation", section: "Allocations", href: "/allocations/fg", keywords: "assign vehicle driver", icon: Truck, visible: allowFg && can(user, "view_allocations") },
      { name: "Combine Workbench", section: "Allocations", href: "/allocations/fg/combine", keywords: "consolidate multi stop", icon: Combine, visible: allowFg && can(user, "allocate_trips") },
      { name: "Delivery Trips", section: "Trips & Reports", href: "/trips", keywords: "actual km odometer complete reopen", icon: Truck, visible: allowFg && can(user, "view_trips") },
      { name: "Full Trip Details", section: "Trips & Reports", href: "/trips/full-details", keywords: "360 grid export", icon: FileSpreadsheet, visible: allowFg && can(user, "view_trips") },
      { name: "Executive Analytics", section: "Trips & Reports", href: "/analytics", keywords: "charts cbm kg cost", icon: BarChart3, visible: allowFg && can(user, "view_analytics") },
      { name: "All Master Reports", section: "Trips & Reports", href: "/reports", keywords: "financial cost share statements", icon: FileSpreadsheet, visible: allowFg && can(user, "view_cost_reports") },
      { name: "Fixed Fleet Costs", section: "Trips & Reports", href: "/reports/fixed", keywords: "monthly rent quota", icon: Building2, visible: allowFg && can(user, "view_cost_reports") },
      { name: "KM-Based Fleet", section: "Trips & Reports", href: "/reports/km-based", keywords: "commercial variable", icon: Gauge, visible: allowFg && can(user, "view_cost_reports") },
      { name: "Outside & Ad-Hoc", section: "Trips & Reports", href: "/reports/adhoc", keywords: "third party hired", icon: Truck, visible: allowFg && can(user, "view_cost_reports") },
      { name: "Shuttle Dashboard", section: "Shuttle", href: "/shuttle", keywords: "internal lorry bay", icon: Repeat, visible: allowShuttle && can(user, "view_shuttle") },
      { name: "Security Gate UI", section: "Shuttle", href: "/shuttle/gate", keywords: "in out loading", icon: ShieldCheck, visible: allowShuttle && can(user, "shuttle_gate_capture") },
      { name: "Shuttle Records & Audit", section: "Shuttle", href: "/shuttle/records", keywords: "logs history delay", icon: FileSpreadsheet, visible: allowShuttle && can(user, "view_shuttle") },
      { name: "Shuttle Analytics & Simulator", section: "Shuttle", href: "/shuttle/analytics", keywords: "what if capacity", icon: BarChart3, visible: allowShuttle && can(user, "view_shuttle") },
      { name: "Shuttle Settings", section: "Shuttle", href: "/shuttle/settings", keywords: "points users backups", icon: Settings, visible: allowShuttle && (user?.roleCode === "SUPER_ADMIN" || user?.roleCode === "ADMIN") },
      { name: "Vehicles Registry", section: "Fleet & Masters", href: "/fleet/vehicles", keywords: "lorry truck fleet", icon: Truck, visible: allowFg && can(user, "view_fleet") },
      { name: "Outside / Ad-Hoc Fleet", section: "Fleet & Masters", href: "/fleet/adhoc", keywords: "hired vendor", icon: Truck, visible: allowFg && can(user, "view_fleet") },
      { name: "Fleet Availability", section: "Fleet & Masters", href: "/fleet/availability", keywords: "status free busy", icon: CalendarDays, visible: allowFg && can(user, "view_fleet") },
      { name: "Running Matrix", section: "Fleet & Masters", href: "/fleet/matrix", keywords: "calendar daily log", icon: FileSpreadsheet, visible: allowFg && can(user, "view_fleet") },
      { name: "Drivers Registry", section: "Fleet & Masters", href: "/fleet/drivers", keywords: "license phone", icon: Users, visible: allowFg && can(user, "view_fleet") },
      { name: "Location Master", section: "Fleet & Masters", href: "/locations", keywords: "plants customers", icon: MapPin, visible: allowFg && can(user, "view_locations") },
      { name: "Route Master", section: "Fleet & Masters", href: "/routes", keywords: "corridors stops km", icon: Route, visible: allowFg && can(user, "view_locations") },
      { name: "Master Data", section: "Fleet & Masters", href: "/master-data", keywords: "plants operations vehicle types", icon: Database, visible: can(user, "edit_master_data") },
      { name: "Fuel Rate Index", section: "Fleet & Masters", href: "/fuel-rates", keywords: "diesel monthly", icon: Fuel, visible: can(user, "manage_fuel_rates") },
      { name: "System Settings", section: "Admin", href: "/settings", keywords: "users roles permissions backup rules", icon: Settings, visible: can(user, "manage_users") || can(user, "manage_mail_templates") || can(user, "manage_backups") },
    ];
    return all.filter((p) => p.visible);
  }, [user, allowFg, allowShuttle]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return pages;
    return pages.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.section.toLowerCase().includes(q) ||
        p.keywords.toLowerCase().includes(q) ||
        p.href.toLowerCase().includes(q)
    );
  }, [pages, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === "Enter" && filtered[selectedIndex]) {
        e.preventDefault();
        router.push(filtered[selectedIndex].href);
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, filtered, selectedIndex, router, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 !mt-0 z-[80] bg-slate-900/60 backdrop-blur-xs flex items-start justify-center pt-[12vh] px-3 print:hidden"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200">
          <Search className="w-4 h-4 text-indigo-600 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Quick jump to any page (e.g. Trips, Reports, Shuttle, Settings)..."
            className="flex-1 text-sm text-slate-900 placeholder-slate-400 outline-none bg-transparent"
          />
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200 rounded">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto py-1.5 divide-y divide-slate-50">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No matching pages found for &quot;{query}&quot;
            </div>
          ) : (
            filtered.map((p, idx) => {
              const Icon = p.icon;
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={p.href}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    router.push(p.href);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between px-4 py-2.5 text-left transition-colors cursor-pointer ${
                    isSelected ? "bg-indigo-50 text-indigo-900" : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{p.name}</p>
                      <p className="text-[10px] text-slate-400 font-medium">{p.section}</p>
                    </div>
                  </div>
                  <ArrowRight
                    className={`w-3.5 h-3.5 shrink-0 ${isSelected ? "text-indigo-600" : "text-slate-300"}`}
                  />
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500 font-medium">
          <span>Use ↑ ↓ arrows to navigate, Enter to open</span>
          <span>Ctrl + K</span>
        </div>
      </div>
    </div>
  );
};
