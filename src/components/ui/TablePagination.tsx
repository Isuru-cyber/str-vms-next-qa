"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Maximize2, Minimize2, Rows3, Check } from "lucide-react";
import { GridColumnManager } from "@/components/ui/GridColumnManager";

const PAGE_SIZE_OPTIONS = [25, 50, 100, 200];

export function usePagination<T>(items: T[], initialPageSize = 50, storageKey?: string) {
  const [pageSize, setPageSize] = useState<number>(initialPageSize);
  const [currentPage, setCurrentPage] = useState<number>(1);

  useEffect(() => {
    if (!storageKey) return;
    try {
      const saved = localStorage.getItem(`vms_page_size_${storageKey}`);
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (PAGE_SIZE_OPTIONS.includes(parsed)) {
          setPageSize(parsed);
        }
      } else if (initialPageSize === 50) {
        // Check global default fetched once into sessionStorage
        const globalDefault = sessionStorage.getItem("vms_default_max_rows");
        if (globalDefault) {
          const parsed = parseInt(globalDefault, 10);
          if (!isNaN(parsed) && parsed >= 10) setPageSize(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(1);
    }
  }, [totalItems, pageSize, currentPage, totalPages]);

  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, safePage, pageSize]);

  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    setCurrentPage(1);
    if (storageKey) {
      try {
        localStorage.setItem(`vms_page_size_${storageKey}`, String(newSize));
      } catch {
        // ignore
      }
    }
  };

  return {
    paginatedItems,
    currentPage: safePage,
    totalPages,
    totalItems,
    pageSize,
    setCurrentPage,
    setPageSize: handlePageSizeChange,
  };
}

interface TablePaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  itemLabel?: string;
}

export function TablePagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  itemLabel = "records",
}: TablePaginationProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const densityRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [densityOpen, setDensityOpen] = useState(false);
  const [density, setDensity] = useState<"spacious" | "comfortable" | "compact">("comfortable");

  useEffect(() => {
    const readDensity = () => {
      const attr = document.documentElement.getAttribute("data-density");
      if (attr === "compact" || attr === "comfortable" || attr === "spacious") {
        setDensity(attr);
      }
    };
    readDensity();
    const onChanged = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      if (next === "compact" || next === "comfortable" || next === "spacious") {
        setDensity(next);
      }
    };
    window.addEventListener("str-vms-density-changed", onChanged);
    return () => window.removeEventListener("str-vms-density-changed", onChanged);
  }, []);

  useEffect(() => {
    if (!densityOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (densityRef.current && !densityRef.current.contains(e.target as Node)) {
        setDensityOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [densityOpen]);

  const handleSelectDensity = async (next: "spacious" | "comfortable" | "compact") => {
    setDensity(next);
    setDensityOpen(false);
    document.documentElement.setAttribute("data-density", next);
    localStorage.setItem("str_vms_table_density", next);
    window.dispatchEvent(new CustomEvent("str-vms-density-changed", { detail: next }));
    try {
      await fetch("/api/settings/ui-preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableDensity: next }),
      });
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const parent =
      (barRef.current?.closest('[data-fullscreen-root="true"]') as HTMLElement | null) ||
      barRef.current?.parentElement;
    if (!parent) return;
    if (isFullscreen) {
      parent.classList.add("vms-table-fullscreen");
    } else {
      parent.classList.remove("vms-table-fullscreen");
    }
    return () => {
      parent.classList.remove("vms-table-fullscreen");
    };
  }, [isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isFullscreen]);

  const startIdx = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIdx = Math.min(currentPage * pageSize, totalItems);

  return (
    <div
      ref={barRef}
      className="px-2.5 py-[2px] bg-slate-50/95 border-t border-slate-200 flex items-center justify-between gap-2 text-[11px] print:hidden shrink-0"
    >
      <div className="flex items-center gap-1.5 text-slate-600 min-w-0">
        <span className="tabular-nums font-medium whitespace-nowrap">
          <strong className="text-slate-900">{startIdx}–{endIdx}</strong> /{" "}
          <strong className="text-slate-900">{totalItems.toLocaleString()}</strong>
          <span className="hidden sm:inline"> {itemLabel}</span>
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-slate-400 font-medium hidden sm:inline">Rows:</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-5 px-1 rounded border border-slate-200 bg-white text-slate-700 font-semibold text-[11px] focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
        <GridColumnManager containerRef={barRef} tableId={itemLabel} />
        <div className="relative" ref={densityRef}>
          <button
            type="button"
            onClick={() => setDensityOpen((v) => !v)}
            className={`h-5 w-5 inline-flex items-center justify-center rounded border transition cursor-pointer ${
              density === "compact"
                ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                : density === "spacious"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
            }`}
            title={`Row Density: ${density}`}
          >
            <Rows3 className="w-3 h-3" />
          </button>
          {densityOpen && (
            <div className="absolute bottom-7 left-0 z-50 w-36 bg-white border border-slate-200 rounded-xl shadow-lg p-1 text-[11px]">
              <div className="px-2 py-1 text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                Row Density
              </div>
              {(["compact", "comfortable", "spacious"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => handleSelectDensity(opt)}
                  className={`w-full flex items-center justify-between px-2 py-1 rounded-lg text-left font-semibold capitalize transition cursor-pointer ${
                    density === opt ? "bg-indigo-50 text-indigo-700" : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <span>{opt}</span>
                  {density === opt && <Check className="w-3 h-3 text-indigo-600" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={currentPage <= 1}
          className="h-5 w-5 inline-flex items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          title="First Page"
        >
          <ChevronsLeft className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          className="h-5 px-1.5 inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronLeft className="w-3 h-3" />
          <span className="hidden sm:inline">Prev</span>
        </button>

        <span className="px-1.5 text-[11px] font-bold text-slate-700 tabular-nums whitespace-nowrap">
          {currentPage} / {totalPages}
        </span>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage >= totalPages}
          className="h-5 px-1.5 inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={currentPage >= totalPages}
          className="h-5 w-5 inline-flex items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          title="Last Page"
        >
          <ChevronsRight className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={() => setIsFullscreen((v) => !v)}
          className={`h-5 w-5 inline-flex items-center justify-center rounded border transition cursor-pointer ml-1 ${
            isFullscreen
              ? "bg-indigo-600 text-white border-indigo-600"
              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
          }`}
          title={isFullscreen ? "Exit Fullscreen (ESC)" : "Fullscreen Table"}
        >
          {isFullscreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
        </button>
      </div>
    </div>
  );
}
