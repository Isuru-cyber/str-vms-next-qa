import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Truck, Repeat, ArrowRight, ShieldCheck } from "lucide-react";
import { getSession } from "@/lib/auth";
import { hasFgAccess, hasShuttleAccess, can, isAdmin } from "@/lib/permission-utils";

export const dynamic = "force-dynamic";

export default async function SelectModulePage() {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  const fg = hasFgAccess(user);
  const shuttle = hasShuttleAccess(user);

  if (fg && !shuttle) redirect("/");
  if (shuttle && !fg) {
    redirect(can(user, "view_shuttle") || isAdmin(user) ? "/shuttle" : "/shuttle/gate");
  }
  if (!fg && !shuttle) {
    redirect("/login");
  }

  const shuttleHref = can(user, "view_shuttle") || isAdmin(user) ? "/shuttle" : "/shuttle/gate";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 flex flex-col items-center justify-center p-6">
      <div className="max-w-3xl w-full space-y-8">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-indigo-200 text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            Welcome, {user.name}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Select Workspace Module
          </h1>
          <p className="text-sm text-slate-400">
            Choose the operation module you want to work in
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {/* FG Delivery Module */}
          <Link
            href="/"
            className="group bg-white/5 hover:bg-white/10 border border-white/15 hover:border-indigo-400/60 rounded-2xl p-6 transition-all duration-200 flex flex-col justify-between space-y-6 shadow-xl"
          >
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-lg">
                <Truck className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-white group-hover:text-indigo-300 transition-colors">
                  FG Delivery Module
                </h2>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Transport Requests, Single &amp; Combine Allocations, Delivery Trips, Datatex Reconciliation, and Cost Reports.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs font-bold text-indigo-300 pt-2 border-t border-white/10">
              <span>Enter FG Delivery</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          {/* Shuttle Operation Module */}
          <Link
            href={shuttleHref}
            className="group bg-white/5 hover:bg-white/10 border border-white/15 hover:border-emerald-400/60 rounded-2xl p-6 transition-all duration-200 flex flex-col justify-between space-y-6 shadow-xl"
          >
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-lg">
                <Repeat className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-white group-hover:text-emerald-300 transition-colors">
                  Shuttle Operation Module
                </h2>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Live Shuttle Lorry Monitor, Security Gate Capture, Transit Delay Tracking, Simulator, and Shuttle Settings.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs font-bold text-emerald-300 pt-2 border-t border-white/10">
              <span>Enter Shuttle Operation</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
