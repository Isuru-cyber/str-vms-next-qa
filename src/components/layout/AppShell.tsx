"use client";

import React, { useState, useEffect } from "react";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { ThemeProvider } from "./ThemeContext";
import { FirstLoginPasswordModal } from "./FirstLoginPasswordModal";
import { MonthlyFuelRateAlertModal } from "./MonthlyFuelRateAlertModal";
import { MonthEndLockAlertModal } from "./MonthEndLockAlertModal";
import { GlobalCommandPalette } from "./GlobalCommandPalette";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { SessionUser } from "@/lib/auth";
import type { CurrentFuelRateInfo } from "@/lib/fuel-rate";
import type { TripLockConfig } from "@/lib/constants";
import type { UserUiPreferences } from "@/app/api/settings/ui-preferences/route";

interface AppShellProps {
  user: SessionUser | null;
  children: React.ReactNode;
  unreadNotifications?: number;
  fuelRateInfo?: CurrentFuelRateInfo | null;
  tripLockConfig?: TripLockConfig | null;
}

export const AppShell: React.FC<AppShellProps> = ({
  user,
  children,
  unreadNotifications = 0,
  fuelRateInfo = null,
  tripLockConfig = null,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [uiPrefs, setUiPrefs] = useState<UserUiPreferences>({
    adminHiddenPages: [],
    personalHiddenPages: [],
    pinnedPages: [],
    defaultLandingPage: "/",
    tableDensity: "comfortable",
  });

  useEffect(() => {
    const saved = localStorage.getItem("str_vms_sidebar_collapsed");
    if (saved !== null) {
      setSidebarCollapsed(saved === "true");
    }
    const savedDensity = localStorage.getItem("str_vms_table_density");
    if (savedDensity === "compact" || savedDensity === "comfortable" || savedDensity === "spacious") {
      document.documentElement.setAttribute("data-density", savedDensity);
      setUiPrefs((prev) => ({ ...prev, tableDensity: savedDensity }));
    }
  }, []);

  // Load user UI preferences + system default max rows once per mount
  useEffect(() => {
    if (!user) return;
    fetch("/api/settings/ui-preferences")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && d.preferences) {
          setUiPrefs(d.preferences);
          const resolvedDensity = d.preferences.tableDensity || "comfortable";
          document.documentElement.setAttribute("data-density", resolvedDensity);
          localStorage.setItem("str_vms_table_density", resolvedDensity);
          window.dispatchEvent(new CustomEvent("str-vms-density-changed", { detail: resolvedDensity }));
        }
      })
      .catch(() => {});

    const applySidebarCssVars = (rules: any) => {
      if (!rules) return;
      const root = document.documentElement;
      if (rules.sidebarWidthPx) root.style.setProperty("--sidebar-width", `${rules.sidebarWidthPx}px`);
      if (rules.sidebarFontSizePx) root.style.setProperty("--sidebar-font-size", `${rules.sidebarFontSizePx}px`);
      if (rules.sidebarSectionGapPx !== undefined) root.style.setProperty("--sidebar-section-gap", `${rules.sidebarSectionGapPx}px`);
      if (rules.sidebarItemGapPx !== undefined) root.style.setProperty("--sidebar-item-gap", `${rules.sidebarItemGapPx}px`);
      if (rules.sidebarItemPaddingPx !== undefined) root.style.setProperty("--sidebar-item-py", `${rules.sidebarItemPaddingPx}px`);
    };

    fetch("/api/settings/system-rules")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && d.rules) {
          if (d.rules.defaultMaxRows) {
            sessionStorage.setItem("vms_default_max_rows", String(d.rules.defaultMaxRows));
          }
          applySidebarCssVars(d.rules);
        }
      })
      .catch(() => {});

    const onSystemRulesUpdated = (e: Event) => {
      const detail = (e as CustomEvent<any>).detail;
      if (detail) {
        if (detail.defaultMaxRows) {
          sessionStorage.setItem("vms_default_max_rows", String(detail.defaultMaxRows));
        }
        applySidebarCssVars(detail);
      }
    };

    const onPrefsUpdated = (e: Event) => {
      const detail = (e as CustomEvent<UserUiPreferences>).detail;
      if (detail) setUiPrefs(detail);
    };
    const onDensityChanged = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      if (next === "compact" || next === "comfortable" || next === "spacious") {
        setUiPrefs((prev) => ({ ...prev, tableDensity: next }));
      }
    };
    window.addEventListener("str-vms-ui-prefs-updated", onPrefsUpdated);
    window.addEventListener("str-vms-system-rules-updated", onSystemRulesUpdated);
    window.addEventListener("str-vms-density-changed", onDensityChanged);
    return () => {
      window.removeEventListener("str-vms-ui-prefs-updated", onPrefsUpdated);
      window.removeEventListener("str-vms-system-rules-updated", onSystemRulesUpdated);
      window.removeEventListener("str-vms-density-changed", onDensityChanged);
    };
  }, [user]);

  // Global Ctrl+K / Cmd+K Quick Search shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleToggleDensity = async (next?: "spacious" | "comfortable" | "compact") => {
    const target: "spacious" | "comfortable" | "compact" =
      next ?? (uiPrefs.tableDensity === "compact" ? "comfortable" : "compact");
    setUiPrefs((prev) => ({ ...prev, tableDensity: target }));
    document.documentElement.setAttribute("data-density", target);
    localStorage.setItem("str_vms_table_density", target);
    try {
      await fetch("/api/settings/ui-preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableDensity: target }),
      });
    } catch {}
  };

  const handleUpdatePersonalSidebar = async (personalHiddenPages: string[], pinnedPages: string[]) => {
    setUiPrefs((prev) => ({ ...prev, personalHiddenPages, pinnedPages }));
    try {
      await fetch("/api/settings/ui-preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ personalHiddenPages, pinnedPages }),
      });
    } catch {}
  };

  const toggleSidebar = () => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setMobileDrawerOpen((prev) => !prev);
    } else {
      setSidebarCollapsed((prev) => {
        const next = !prev;
        localStorage.setItem("str_vms_sidebar_collapsed", String(next));
        return next;
      });
    }
  };

  return (
    <ThemeProvider initialTheme={user?.themePreference || "material"}>
      <ToastProvider>
      <div className="flex h-screen overflow-hidden bg-[hsl(var(--background))] relative print:h-auto print:overflow-visible print:block print:bg-white">
        {/* Mobile Backdrop Overlay */}
        {mobileDrawerOpen && (
          <div
            onClick={() => setMobileDrawerOpen(false)}
            className="fixed inset-0 !mt-0 bg-black/60 z-40 md:hidden backdrop-blur-xs transition-opacity animate-in fade-in duration-200 print:hidden"
          />
        )}

        <Sidebar
          user={user}
          collapsed={sidebarCollapsed}
          onToggle={toggleSidebar}
          mobileOpen={mobileDrawerOpen}
          onCloseMobile={() => setMobileDrawerOpen(false)}
          uiPrefs={uiPrefs}
          onSavePersonalSidebar={handleUpdatePersonalSidebar}
        />
        <div className="flex flex-col flex-1 min-w-0 overflow-hidden print:overflow-visible print:h-auto">
          <Header
            user={user}
            unreadNotifications={unreadNotifications}
            sidebarCollapsed={sidebarCollapsed}
            onToggleSidebar={toggleSidebar}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
            tableDensity={uiPrefs.tableDensity}
            onToggleDensity={handleToggleDensity}
          />
          <main className="flex-1 overflow-y-auto px-2 pt-2 pb-[2px] sm:px-3 sm:pt-2 sm:pb-[2px] scrollbar-thin print:overflow-visible print:h-auto print:p-0">
            <div className="w-full space-y-2">
              {children}
            </div>
          </main>
        </div>
        <GlobalCommandPalette
          user={user}
          open={commandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
        />
        <FirstLoginPasswordModal user={user} />
        <MonthlyFuelRateAlertModal user={user} fuelRateInfo={fuelRateInfo} />
        <MonthEndLockAlertModal user={user} tripLockConfig={tripLockConfig} />
      </div>
      </ToastProvider>
    </ThemeProvider>
  );
};
