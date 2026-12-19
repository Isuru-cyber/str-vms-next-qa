"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Fuel, CheckCircle2, ArrowRight, X, AlertTriangle } from "lucide-react";
import { SessionUser } from "@/lib/auth";
import type { CurrentFuelRateInfo } from "@/lib/fuel-rate";

interface MonthlyFuelRateAlertModalProps {
  user: SessionUser | null;
  fuelRateInfo?: CurrentFuelRateInfo | null;
}

export function MonthlyFuelRateAlertModal({
  user,
  fuelRateInfo,
}: MonthlyFuelRateAlertModalProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);

  const isEligibleRole =
    user?.roleCode === "SUPER_ADMIN" || user?.roleCode === "ADMIN";

  useEffect(() => {
    if (!user || !isEligibleRole || !fuelRateInfo?.periodMonth) return;
    // Don't overlap if user must change password first
    if (user.mustChangePassword) return;

    const storageKey = `str_vms_fuel_alert_ack_${fuelRateInfo.periodMonth}_${user.id}`;
    const alreadyAck = localStorage.getItem(storageKey);
    if (!alreadyAck) {
      setIsOpen(true);
    }
  }, [user, isEligibleRole, fuelRateInfo?.periodMonth]);

  if (!isOpen || !user || !isEligibleRole || !fuelRateInfo) {
    return null;
  }

  const handleAcknowledge = (navigateToFuelRates = false) => {
    const storageKey = `str_vms_fuel_alert_ack_${fuelRateInfo.periodMonth}_${user.id}`;
    localStorage.setItem(storageKey, new Date().toISOString());
    setIsOpen(false);
    if (navigateToFuelRates) {
      router.push("/fuel-rates");
    }
  };

  const canManageFuelRates =
    user.roleCode === "SUPER_ADMIN" ||
    user.permissions?.includes("manage_fuel_rates");

  return (
    <div className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-500 to-orange-600 px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-white/20 rounded-xl">
              <Fuel className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-tight">
                Monthly Fuel Rate Check ({fuelRateInfo.periodMonth})
              </h3>
              <p className="text-[11px] text-amber-100 font-medium">
                First Login Reminder for {user.roleCode === "SUPER_ADMIN" ? "Super Admin" : "Admin"}
              </p>
            </div>
          </div>
          <button
            onClick={() => handleAcknowledge(false)}
            className="p-1 rounded-lg hover:bg-white/20 transition-colors"
            title="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl p-3.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 leading-relaxed">
              <p className="font-semibold mb-1">
                Please verify this month&apos;s Diesel Rate before trip allocations.
              </p>
              <p className="text-amber-800">
                {fuelRateInfo.isAutoCarried
                  ? "This month's rate was automatically carried forward from the previous month. If diesel prices changed, please update it."
                  : "Please confirm the active diesel rate for this month is up to date."}
              </p>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Active Rate ({fuelRateInfo.periodMonth})
              </span>
              <span className="text-xl font-extrabold text-slate-900">
                LKR {fuelRateInfo.dieselRate.toFixed(2)}{" "}
                <span className="text-xs font-semibold text-slate-500">/ L</span>
              </span>
            </div>
            <span
              className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                fuelRateInfo.isLocked
                  ? "bg-slate-200 text-slate-700"
                  : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {fuelRateInfo.isLocked ? "LOCKED" : "ACTIVE"}
            </span>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Past trips keep their recorded rate snapshot so historical data and reports remain unaffected if you update the rate.
          </p>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            onClick={() => handleAcknowledge(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Looks Good
          </button>
          {canManageFuelRates && (
            <button
              onClick={() => handleAcknowledge(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 shadow-xs transition-colors"
            >
              Check / Update Rate
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
