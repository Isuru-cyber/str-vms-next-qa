import React from "react";

export default function DashboardLoading() {
  return (
    <div className="space-y-3 animate-pulse w-full">
      {/* Top Toolbar Skeleton */}
      <div className="bg-white rounded-xl border border-slate-200 p-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="h-8 w-28 bg-slate-200/80 rounded-lg" />
          <div className="h-8 w-44 bg-slate-100 rounded-lg" />
          <div className="h-8 w-24 bg-slate-100 rounded-lg hidden sm:block" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-8 w-24 bg-slate-200/80 rounded-lg" />
          <div className="h-8 w-28 bg-indigo-100 rounded-lg" />
        </div>
      </div>

      {/* Main Content / Table Skeleton */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="h-9 bg-slate-200/70 border-b border-slate-200" />
        <div className="divide-y divide-slate-100">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div key={idx} className="px-4 py-2.5 flex items-center gap-4">
              <div className="h-3.5 w-20 bg-slate-200/70 rounded" />
              <div className="h-3.5 w-32 bg-slate-100 rounded" />
              <div className="h-3.5 flex-1 bg-slate-100 rounded" />
              <div className="h-3.5 w-20 bg-slate-100 rounded hidden md:block" />
              <div className="h-3.5 w-16 bg-slate-200/70 rounded" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
