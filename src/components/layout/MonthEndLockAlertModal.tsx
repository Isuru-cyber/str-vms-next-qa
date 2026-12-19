"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Calendar, AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import type { TripLockConfig } from "@/lib/constants";

interface MonthEndLockAlertModalProps {
  user: SessionUser | null;
  tripLockConfig?: TripLockConfig | null;
}

export function MonthEndLockAlertModal({
  user,
  tripLockConfig,
}: MonthEndLockAlertModalProps) {
  const router = useRouter();
  const [dismissedForNow, setDismissedForNow] = useState(false);
  const [locking, setLocking] = useState(false);
  const [lockedSuccess, setLockedSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isEligible =
    user?.roleCode === "SUPER_ADMIN" || user?.roleCode === "ADMIN";

  if (
    !user ||
    !isEligible ||
    !tripLockConfig ||
    tripLockConfig.isPreviousMonthLocked ||
    dismissedForNow ||
    user.mustChangePassword
  ) {
    return null;
  }

  const handleLockPreviousMonth = async () => {
    setLocking(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/settings/trip-locks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "LOCK_MONTH",
          month: tripLockConfig.previousMonth,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || "Failed to lock month.");
        return;
      }
      setLockedSuccess(true);
      setTimeout(() => {
        setDismissedForNow(true);
        router.refresh();
      }, 900);
    } catch {
      setErrorMsg("Network error while locking month.");
    } finally {
      setLocking(false);
    }
  };

  return (
    <div className="fixed inset-0 !mt-0 z-[55] flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
        <div className="bg-gradient-to-r from-rose-600 to-amber-600 px-5 py-4 text-white flex items-center gap-3">
          <div className="p-2 bg-white/20 rounded-xl">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold tracking-tight">
              Month-End Lock Reminder ({tripLockConfig.previousMonth})
            </h3>
            <p className="text-[11px] text-rose-100">
              Protect previous month&apos;s Final Reports
            </p>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {lockedSuccess ? (
            <div className="flex items-center gap-2.5 bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>Month {tripLockConfig.previousMonth} is now LOCKED!</span>
            </div>
          ) : (
            <>
              <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl p-3.5">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900 leading-relaxed">
                  <p className="font-bold mb-1">
                    Do you want to lock {tripLockConfig.previousMonth} now?
                  </p>
                  <p className="text-amber-800">
                    Locking prevents any completed trips from{" "}
                    <strong>{tripLockConfig.previousMonth}</strong> from being reopened, keeping Final Reports 100% protected. This reminder will continue to appear until {tripLockConfig.previousMonth} is locked.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                <span className="font-semibold text-slate-600 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-indigo-600" />
                  Target Month
                </span>
                <span className="font-extrabold text-slate-900">
                  {tripLockConfig.previousMonth}
                </span>
              </div>

              {errorMsg && (
                <div className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
                  {errorMsg}
                </div>
              )}
            </>
          )}
        </div>

        {!lockedSuccess && (
          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setDismissedForNow(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100"
            >
              <Clock className="w-3.5 h-3.5" />
              Remind Me Later
            </button>
            <button
              type="button"
              disabled={locking}
              onClick={handleLockPreviousMonth}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs"
            >
              <Lock className="w-3.5 h-3.5" />
              {locking ? "Locking..." : `Lock ${tripLockConfig.previousMonth}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
