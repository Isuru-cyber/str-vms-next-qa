"use client";

import React, { useState, useRef, useEffect } from "react";
import { FileSpreadsheet, ChevronDown, Download } from "lucide-react";

export async function downloadExcelSheet(
  rows: Record<string, any>[],
  filePrefix: string,
  sheetName = "Report"
) {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Message: "No records" }]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const dateStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  XLSX.writeFile(wb, `${filePrefix}_${dateStr}.xlsx`);
}

interface DualExcelExportButtonProps {
  onExportFiltered: () => void;
  onExportFull?: () => void;
  filteredCount?: number;
  fullCount?: number;
  label?: string;
}

export function DualExcelExportButton({
  onExportFiltered,
  onExportFull,
  filteredCount,
  fullCount,
  label = "Export Excel",
}: DualExcelExportButtonProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  if (!onExportFull) {
    return (
      <button
        type="button"
        onClick={onExportFiltered}
        title={label}
        className="h-8 inline-flex items-center gap-1.5 px-2.5 xl:px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0 print:hidden"
      >
        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden xl:inline">{label}</span>
      </button>
    );
  }

  return (
    <div ref={ref} className="relative inline-block shrink-0 print:hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={label}
        className="h-8 inline-flex items-center gap-1.5 px-2.5 xl:px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0"
      >
        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden xl:inline">{label}</span>
        <ChevronDown className="w-3.5 h-3.5 opacity-80 shrink-0" />
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-60 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-40">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onExportFiltered();
            }}
            className="w-full px-3.5 py-2 text-left text-xs hover:bg-emerald-50 flex items-center justify-between gap-2 text-slate-700 font-semibold cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              Current Range / Filtered
            </span>
            {filteredCount !== undefined && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 tabular-nums">
                {filteredCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onExportFull();
            }}
            className="w-full px-3.5 py-2 text-left text-xs hover:bg-indigo-50 flex items-center justify-between gap-2 text-slate-700 font-semibold cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600" />
              Full Dataset (.xlsx)
            </span>
            {fullCount !== undefined && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 tabular-nums">
                {fullCount}
              </span>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
