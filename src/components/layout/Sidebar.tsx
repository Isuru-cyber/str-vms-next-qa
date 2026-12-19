"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  PlusCircle,
  Truck,
  Combine,
  Users,
  Route,
  MapPin,
  Fuel,
  Database,
  BarChart3,
  Settings,
  CalendarDays,
  ChevronRight,
  ChevronDown,
  FileSpreadsheet,
  Building2,
  Gauge,
  ShieldCheck,
  Repeat,
  X,
  Pin,
  SlidersHorizontal,
  Eye,
  EyeOff,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SessionUser } from "@/lib/auth";
import { can, hasFgAccess, hasShuttleAccess } from "@/lib/permission-utils";
import type { UserUiPreferences } from "@/app/api/settings/ui-preferences/route";

interface SidebarProps {
  user: SessionUser | null;
  collapsed?: boolean;
  onToggle?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  uiPrefs?: UserUiPreferences;
  onSavePersonalSidebar?: (personalHiddenPages: string[], pinnedPages: string[]) => Promise<void> | void;
}

interface NavItem {
  name: string;
  href: string;
  icon: any;
  visible: boolean;
}

interface NavGroup {
  key: string;
  title: string;
  items: NavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  user,
  collapsed = false,
  onToggle,
  mobileOpen = false,
  onCloseMobile,
  uiPrefs,
  onSavePersonalSidebar,
}) => {
  const pathname = usePathname();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [draftHidden, setDraftHidden] = useState<string[]>([]);
  const [draftPinned, setDraftPinned] = useState<string[]>([]);

  const adminHiddenSet = new Set(uiPrefs?.adminHiddenPages || []);
  const personalHiddenSet = new Set(uiPrefs?.personalHiddenPages || []);
  const pinnedList = uiPrefs?.pinnedPages || [];

  const openCustomizeModal = () => {
    setDraftHidden(uiPrefs?.personalHiddenPages || []);
    setDraftPinned(uiPrefs?.pinnedPages || []);
    setCustomizeOpen(true);
  };

  const handleSaveCustomize = async () => {
    await onSavePersonalSidebar?.(draftHidden, draftPinned);
    setCustomizeOpen(false);
  };

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const isRouteActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/shuttle") return pathname === "/shuttle";
    if (href === "/allocations/fg") return pathname === "/allocations/fg";
    if (href === "/requests") return pathname === "/requests" || (pathname.startsWith("/requests/") && pathname !== "/requests/create");
    if (href === "/reports") return pathname === "/reports";
    if (href === "/trips") return pathname === "/trips" || (pathname.startsWith("/trips/") && !pathname.startsWith("/trips/full-details"));
    return pathname === href || pathname.startsWith(href + "/");
  };

  const allowFg = hasFgAccess(user);
  const allowShuttle = hasShuttleAccess(user);

  const navGroups: NavGroup[] = [
    {
      key: "overview",
      title: "OVERVIEW",
      items: [
        { name: "Dashboard", href: "/", icon: LayoutDashboard, visible: allowFg && can(user, "view_dashboard") },
      ],
    },
    {
      key: "requests",
      title: "TRANSPORT REQUESTS",
      items: [
        { name: "All Requests", href: "/requests", icon: FileText, visible: allowFg && can(user, "view_requests") },
        { name: "Create Request", href: "/requests/create", icon: PlusCircle, visible: allowFg && can(user, "create_requests") },
      ],
    },
    {
      key: "allocations",
      title: "ALLOCATIONS",
      items: [
        { name: "Single Allocation", href: "/allocations/fg", icon: Truck, visible: allowFg && can(user, "view_allocations") },
        { name: "Combine Workbench", href: "/allocations/fg/combine", icon: Combine, visible: allowFg && can(user, "allocate_trips") },
      ],
    },
    {
      key: "trips_reports",
      title: "TRIPS & REPORTS",
      items: [
        { name: "Delivery Trips", href: "/trips", icon: Truck, visible: allowFg && can(user, "view_trips") },
        { name: "Full Trip Details", href: "/trips/full-details", icon: FileSpreadsheet, visible: allowFg && can(user, "view_trips") },
        { name: "Executive Analytics", href: "/analytics", icon: BarChart3, visible: allowFg && can(user, "view_analytics") },
        { name: "All Master Reports", href: "/reports", icon: FileSpreadsheet, visible: allowFg && can(user, "view_cost_reports") },
        { name: "Fixed Fleet Costs", href: "/reports/fixed", icon: Building2, visible: allowFg && can(user, "view_cost_reports") },
        { name: "KM-Based Fleet", href: "/reports/km-based", icon: Gauge, visible: allowFg && can(user, "view_cost_reports") },
        { name: "Outside & Ad-Hoc", href: "/reports/adhoc", icon: Truck, visible: allowFg && can(user, "view_cost_reports") },
      ],
    },
    {
      key: "shuttle",
      title: "SHUTTLE OPERATION",
      items: [
        { name: "Shuttle Dashboard", href: "/shuttle", icon: Repeat, visible: allowShuttle && can(user, "view_shuttle") },
        { name: "Security Gate UI", href: "/shuttle/gate", icon: ShieldCheck, visible: allowShuttle && can(user, "shuttle_gate_capture") },
        { name: "Records & Audit", href: "/shuttle/records", icon: FileSpreadsheet, visible: allowShuttle && can(user, "view_shuttle") },
        { name: "Analytics & Simulator", href: "/shuttle/analytics", icon: BarChart3, visible: allowShuttle && can(user, "view_shuttle") },
        { name: "Points, Users & Backups", href: "/shuttle/settings", icon: Settings, visible: allowShuttle && (user?.roleCode === "SUPER_ADMIN" || user?.roleCode === "ADMIN") },
      ],
    },
    {
      key: "shared",
      title: "SHARED FLEET & MASTERS",
      items: [
        { name: "Vehicles", href: "/fleet/vehicles", icon: Truck, visible: allowFg && can(user, "view_fleet") },
        { name: "Outside / Ad-Hoc", href: "/fleet/adhoc", icon: Truck, visible: allowFg && can(user, "view_fleet") },
        { name: "Fleet Availability", href: "/fleet/availability", icon: CalendarDays, visible: allowFg && can(user, "view_fleet") },
        { name: "Running Matrix", href: "/fleet/matrix", icon: FileSpreadsheet, visible: allowFg && can(user, "view_fleet") },
        { name: "Drivers", href: "/fleet/drivers", icon: Users, visible: allowFg && can(user, "view_fleet") },
        { name: "Location Master", href: "/locations", icon: MapPin, visible: allowFg && can(user, "view_locations") },
        { name: "Route Master", href: "/routes", icon: Route, visible: allowFg && can(user, "view_locations") },
        { name: "Master Data", href: "/master-data", icon: Database, visible: can(user, "edit_master_data") },
        { name: "Fuel Rate Index", href: "/fuel-rates", icon: Fuel, visible: can(user, "manage_fuel_rates") },
      ],
    },
    {
      key: "system",
      title: "SYSTEM ADMIN",
      items: [
        {
          name: "Settings",
          href: "/settings",
          icon: Settings,
          visible: can(user, "manage_users") || can(user, "manage_mail_templates") || can(user, "manage_backups"),
        },
      ],
    },
  ];

  const isCollapsed = collapsed && !mobileOpen;

  // All pages permitted by role/permissions and not hidden by Admin
  const customizableItems = navGroups.flatMap((g) =>
    g.items
      .filter((item) => item.visible && !adminHiddenSet.has(item.href))
      .map((item) => ({ ...item, groupTitle: g.title }))
  );

  const pinnedNavItems = pinnedList
    .map((href) => customizableItems.find((i) => i.href === href && !personalHiddenSet.has(i.href)))
    .filter((i): i is (NavItem & { groupTitle: string }) => Boolean(i));

  return (
    <>
    <aside
      className={cn(
        "bg-[var(--sidebar-bg)] text-[var(--sidebar-fg)] flex flex-col shrink-0 border-r border-[var(--sidebar-border)] min-h-screen select-none transition-all duration-300 ease-in-out z-50 print:hidden",
        "fixed md:static inset-y-0 left-0",
        mobileOpen ? "translate-x-0 shadow-2xl w-60" : "-translate-x-full md:translate-x-0",
        isCollapsed ? "md:w-14" : "md:w-56"
      )}
    >
      {/* Brand Header */}
      {isCollapsed ? (
        <div className="h-14 flex items-center justify-center border-b border-[var(--sidebar-border)] px-2 shrink-0">
          <button
            type="button"
            onClick={onToggle}
            className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-sm hover:opacity-90 active:scale-95 transition-all cursor-pointer"
            title="Expand sidebar"
          >
            <Truck className="w-5 h-5 text-white transition-transform duration-300 ease-in-out scale-x-[-1]" />
          </button>
        </div>
      ) : (
        <div className="h-14 flex items-center justify-between px-3.5 border-b border-[var(--sidebar-border)] shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggle}
              className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-sm hover:opacity-90 active:scale-95 transition-all cursor-pointer shrink-0 hidden md:flex"
              title="Collapse sidebar"
            >
              <Truck className="w-5 h-5 text-white transition-transform duration-300 ease-in-out scale-x-100" />
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex items-center text-left hover:opacity-85 transition-opacity cursor-pointer select-none min-w-0"
              title="Click to refresh page"
            >
              <span className="font-extrabold text-sm tracking-wider text-white whitespace-nowrap">
                STR TMS
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 md:hidden cursor-pointer"
            title="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Navigation Groups */}
      <div className={cn("flex-1 overflow-y-auto no-scrollbar", isCollapsed ? "py-3 px-1 space-y-2.5" : "py-3.5 px-2.5 space-y-3")}>
        {/* Pinned Favorites Section */}
        {pinnedNavItems.length > 0 && !isCollapsed && (
          <div className="space-y-1 pb-2 border-b border-white/10">
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-amber-300 uppercase">
              <Pin className="w-3 h-3" />
              <span>Pinned</span>
            </div>
            <div className="space-y-1">
              {pinnedNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = isRouteActive(item.href);
                return (
                  <Link
                    key={`pin-${item.href}`}
                    href={item.href}
                    onClick={onCloseMobile}
                    className={cn(
                      "flex items-center gap-2.5 px-3 py-1.5 text-[12.5px] font-medium rounded-lg transition-colors",
                      isActive
                        ? "bg-[var(--sidebar-active)] text-white shadow-sm font-semibold"
                        : "text-amber-100/90 hover:bg-white/10 hover:text-white"
                    )}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.name}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {navGroups.map((group, gIdx) => {
          const visibleItems = group.items.filter(
            (item) => item.visible && !adminHiddenSet.has(item.href) && !personalHiddenSet.has(item.href)
          );
          if (visibleItems.length === 0) return null;

          const hasActiveItem = visibleItems.some((item) => isRouteActive(item.href));
          const isGroupCollapsed = collapsedGroups[group.key] === true && !hasActiveItem;

          if (isCollapsed) {
            return (
              <div key={group.key} className="space-y-1.5">
                {gIdx > 0 && <div className="my-2 border-t border-white/10 mx-2" />}
                <div className="space-y-1.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = isRouteActive(item.href);

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onCloseMobile}
                        title={item.name}
                        className={cn(
                          "flex items-center justify-center w-9 h-9 mx-auto rounded-lg transition-colors group relative",
                          isActive
                            ? "bg-[var(--sidebar-active)] text-white shadow-sm font-semibold"
                            : "text-slate-300 hover:bg-white/10 hover:text-white"
                        )}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="sr-only">{item.name}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          }

          return (
            <div key={group.key} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleGroup(group.key)}
                className="w-full flex items-center justify-between px-2.5 py-1 text-[10px] font-bold tracking-wider text-slate-400 hover:text-white uppercase transition-colors cursor-pointer"
              >
                <span>{group.title}</span>
                {isGroupCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                )}
              </button>

              {!isGroupCollapsed && (
                <div className="space-y-1">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = isRouteActive(item.href);

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onCloseMobile}
                        className={cn(
                          "flex items-center gap-2.5 px-3 py-1.5 text-[12.5px] font-medium rounded-lg transition-colors",
                          isActive
                            ? "bg-[var(--sidebar-active)] text-white shadow-sm font-semibold"
                            : "text-slate-300 hover:bg-white/10 hover:text-white"
                        )}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* User Info Footer */}
      {isCollapsed ? (
        <div className="p-2 border-t border-[var(--sidebar-border)] bg-black/15 flex flex-col items-center gap-2 shrink-0">
          {onSavePersonalSidebar && (
            <button
              type="button"
              onClick={openCustomizeModal}
              className="w-8 h-8 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              title="Customize Sidebar Pages"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          )}
          <Link
            href="/profile"
            onClick={onCloseMobile}
            className="w-8 h-8 rounded-full bg-indigo-500/30 border border-indigo-400/40 flex items-center justify-center font-bold text-xs text-indigo-200 hover:opacity-80 transition-opacity"
            title={`${user?.name || "User"} (${user?.roleCode || "USER"})`}
          >
            {user?.name?.charAt(0) || "U"}
          </Link>
        </div>
      ) : (
        <div className="p-2 border-t border-[var(--sidebar-border)] bg-black/15 space-y-1 shrink-0">
          {onSavePersonalSidebar && (
            <button
              type="button"
              onClick={openCustomizeModal}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
              <span>Customize Sidebar</span>
            </button>
          )}
          <Link
            href="/profile"
            onClick={onCloseMobile}
            className="flex items-center gap-2 px-1.5 py-1 rounded-lg hover:bg-white/10 transition-colors group"
            title="View Profile & Scopes"
          >
            <div className="w-7 h-7 rounded-full bg-indigo-500/30 border border-indigo-400/40 flex items-center justify-center font-bold text-xs text-indigo-200 shrink-0">
              {user?.name?.charAt(0) || "U"}
            </div>
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-xs font-semibold text-white truncate group-hover:text-indigo-200">
                {user?.name || "Guest"}
              </span>
              <span className="text-[9px] text-slate-400 truncate font-medium uppercase tracking-wider">
                {user?.roleCode || "USER"}
              </span>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-white transition-transform shrink-0" />
          </Link>
        </div>
      )}
    </aside>

    {/* Personal Sidebar Customization Modal */}
    {customizeOpen && (
      <div
        className="fixed inset-0 !mt-0 z-[80] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 print:hidden"
        onClick={() => setCustomizeOpen(false)}
      >
        <div
          className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md max-h-[85vh] flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Customize My Sidebar</h3>
              <p className="text-[11px] text-slate-500">Hide unused pages or pin favorites to the top</p>
            </div>
            <button
              type="button"
              onClick={() => setCustomizeOpen(false)}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
            {customizableItems.map((item) => {
              const isHidden = draftHidden.includes(item.href);
              const isPinned = draftPinned.includes(item.href);
              return (
                <div
                  key={item.href}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
                    isHidden ? "bg-slate-50 border-slate-200 opacity-60" : "bg-white border-slate-200"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 truncate">{item.name}</p>
                    <p className="text-[10px] text-slate-400">{item.groupTitle}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setDraftPinned((prev) =>
                          prev.includes(item.href)
                            ? prev.filter((x) => x !== item.href)
                            : [...prev, item.href]
                        )
                      }
                      disabled={isHidden}
                      className={`p-1.5 rounded-lg border transition cursor-pointer disabled:opacity-30 ${
                        isPinned
                          ? "bg-amber-50 text-amber-600 border-amber-300"
                          : "bg-slate-50 text-slate-400 border-slate-200 hover:text-amber-600"
                      }`}
                      title={isPinned ? "Unpin favorite" : "Pin to top"}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftHidden((prev) =>
                          prev.includes(item.href)
                            ? prev.filter((x) => x !== item.href)
                            : [...prev, item.href]
                        );
                        setDraftPinned((prev) => prev.filter((x) => x !== item.href));
                      }}
                      className={`p-1.5 rounded-lg border transition cursor-pointer ${
                        isHidden
                          ? "bg-rose-50 text-rose-600 border-rose-200"
                          : "bg-emerald-50 text-emerald-600 border-emerald-200"
                      }`}
                      title={isHidden ? "Show in sidebar" : "Hide from sidebar"}
                    >
                      {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setDraftHidden([]);
                setDraftPinned([]);
              }}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Reset Default
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCustomizeOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCustomize}
                className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Save Layout
              </button>
            </div>
          </div>
        </div>
      </div>
    )}
    </>
  );
};
