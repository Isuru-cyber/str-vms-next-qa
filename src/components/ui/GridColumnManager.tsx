"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Columns3,
  Pin,
  PinOff,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  X,
  Search,
  ArrowUpDown,
  Layers,
  GripVertical,
} from "lucide-react";

interface GridColMeta {
  origIndex: number; // 0-based index in original DOM
  label: string;
}

interface PersistedGridPrefs {
  order: number[]; // array of origIndex in desired order
  hidden: number[]; // array of origIndex hidden
  pinned: number[]; // array of origIndex pinned left
}

interface GridColumnManagerProps {
  /** Ref to the TablePagination bar whose parentElement contains the <table> */
  containerRef: React.RefObject<HTMLElement | null>;
  /** Optional explicit table key (defaults to pathname + header hash) */
  tableId?: string;
}

function parseCellValueForSort(raw: string): { isNum: boolean; num: number; str: string } {
  const s = (raw || "").trim();
  if (!s || s === "-") return { isNum: false, num: 0, str: "" };
  // Try stripping currency / units / commas
  const cleaned = s
    .replace(/^Rs\.?\s*/i, "")
    .replace(/\s*(KM|KG|CBM|m³|%|Trips|min|m|h)\s*$/i, "")
    .replace(/,/g, "")
    .trim();
  if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
    return { isNum: true, num: parseFloat(cleaned), str: s.toLowerCase() };
  }
  return { isNum: false, num: 0, str: s.toLowerCase() };
}

export function GridColumnManager({ containerRef, tableId }: GridColumnManagerProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [groupMenuOpen, setGroupMenuOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [colSearch, setColSearch] = useState("");
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const [columns, setColumns] = useState<GridColMeta[]>([]);
  const [order, setOrder] = useState<number[]>([]);
  const [hidden, setHidden] = useState<number[]>([]);
  const [pinned, setPinned] = useState<number[]>([]);
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [groupCol, setGroupCol] = useState<number | null>(null);
  const [resolvedKey, setResolvedKey] = useState<string>("");

  const sortMenuRef = useRef<HTMLDivElement>(null);
  const groupMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(e.target as Node)) {
        setSortMenuOpen(false);
      }
      if (groupMenuRef.current && !groupMenuRef.current.contains(e.target as Node)) {
        setGroupMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  // Locate the table inside parent container
  const getTable = useCallback((): HTMLTableElement | null => {
    const parent = containerRef.current?.parentElement;
    if (!parent) return null;
    return parent.querySelector("table");
  }, [containerRef]);

  // Discover columns and load persisted prefs
  useEffect(() => {
    const table = getTable();
    if (!table) return;

    const headerCells = Array.from(table.querySelectorAll("thead tr th"));
    if (headerCells.length === 0) return;

    const discovered: GridColMeta[] = headerCells.map((th, idx) => {
      if (!th.hasAttribute("data-orig-col")) {
        th.setAttribute("data-orig-col", String(idx));
      }
      const label = (th.textContent || "").replace(/\s+/g, " ").trim() || `Col ${idx + 1}`;
      return { origIndex: Number(th.getAttribute("data-orig-col")), label };
    });

    const sig = discovered.map((c) => c.label).join("|").slice(0, 80);
    const key = `vms_grid_v1_${tableId || (typeof window !== "undefined" ? window.location.pathname : "")}_${sig}`;
    setResolvedKey(key);
    setColumns(discovered);

    // Ensure every td knows its original column index
    table.querySelectorAll("tbody tr").forEach((tr) => {
      if (tr.hasAttribute("data-grid-group-row")) return;
      Array.from(tr.children).forEach((td, idx) => {
        if (!td.hasAttribute("data-orig-col") && td.tagName === "TD" && (td as HTMLTableCellElement).colSpan === 1) {
          td.setAttribute("data-orig-col", String(idx));
        }
      });
    });

    // Load persisted prefs
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedGridPrefs;
        const validIds = new Set(discovered.map((c) => c.origIndex));
        const loadedOrder = (parsed.order || []).filter((id) => validIds.has(id));
        const missing = discovered.map((c) => c.origIndex).filter((id) => !loadedOrder.includes(id));
        setOrder([...loadedOrder, ...missing]);
        setHidden((parsed.hidden || []).filter((id) => validIds.has(id)));
        setPinned((parsed.pinned || []).filter((id) => validIds.has(id)));
        return;
      }
    } catch {}

    setOrder(discovered.map((c) => c.origIndex));
    setHidden([]);
    setPinned([]);
  }, [getTable, tableId]);

  // Persist prefs
  useEffect(() => {
    if (!resolvedKey || order.length === 0) return;
    try {
      const payload: PersistedGridPrefs = { order, hidden, pinned };
      localStorage.setItem(resolvedKey, JSON.stringify(payload));
    } catch {}
  }, [resolvedKey, order, hidden, pinned]);

  // Apply column order, visibility, pinning (sticky left), sorting & grouping safely
  const applyGrid = useCallback(() => {
    const table = getTable();
    if (!table || columns.length === 0 || order.length === 0) return;

    const uid = resolvedKey.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60) || "default_grid";
    table.setAttribute("data-vms-grid", uid);

    // 1. Tag any newly rendered td cells with data-orig-col & remove previous group rows
    const tbody = table.querySelector("tbody");
    if (tbody) {
      tbody.querySelectorAll("tr[data-grid-group-row='1']").forEach((el) => el.remove());
      tbody.querySelectorAll("tr").forEach((tr) => {
        const cells = Array.from(tr.children) as HTMLTableCellElement[];
        if (cells.length === columns.length) {
          cells.forEach((td, i) => {
            if (!td.hasAttribute("data-orig-col")) {
              td.setAttribute("data-orig-col", String(i));
            }
          });
        }
      });
    }

    // 2. Reorder <th> and <td> inside their own <tr> (same parent, 100% React-safe)
    const desiredOrder = order.filter((id) => columns.some((c) => c.origIndex === id));
    const applyRowOrder = (tr: Element) => {
      const children = Array.from(tr.children) as HTMLElement[];
      if (children.length !== columns.length) return;
      const byOrig = new Map<number, HTMLElement>();
      children.forEach((c) => {
        const o = Number(c.getAttribute("data-orig-col"));
        if (!isNaN(o)) byOrig.set(o, c);
      });
      if (byOrig.size !== columns.length) return;
      let changed = false;
      for (let i = 0; i < desiredOrder.length; i++) {
        if (children[i] !== byOrig.get(desiredOrder[i])) {
          changed = true;
          break;
        }
      }
      if (!changed) return;
      desiredOrder.forEach((id) => {
        const node = byOrig.get(id);
        if (node) tr.appendChild(node);
      });
    };

    const headRow = table.querySelector("thead tr");
    if (headRow) applyRowOrder(headRow);
    if (tbody) {
      tbody.querySelectorAll("tr").forEach((tr) => {
        if (!tr.hasAttribute("data-grid-group-row")) applyRowOrder(tr);
      });
    }

    // 3. Inject CSS for hidden & pinned columns (zero DOM removal)
    const styleId = `vms-grid-style-${uid}`;
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }

    const cssRules: string[] = [];
    hidden.forEach((origIdx) => {
      cssRules.push(`table[data-vms-grid="${uid}"] [data-orig-col="${origIdx}"] { display: none !important; }`);
    });

    // Calculate sticky left offsets in current visual order for pinned, non-hidden cols
    let leftOffset = 0;
    const activePinnedOrder = desiredOrder.filter((id) => pinned.includes(id) && !hidden.includes(id));
    activePinnedOrder.forEach((origIdx, i) => {
      const th = table.querySelector(`thead th[data-orig-col="${origIdx}"]`) as HTMLElement | null;
      const width = th ? Math.max(40, Math.round(th.getBoundingClientRect().width)) : 120;
      const isLast = i === activePinnedOrder.length - 1;
      const shadowRule = isLast ? "box-shadow: 2px 0 6px -2px rgba(15, 23, 42, 0.16);" : "";

      cssRules.push(
        `table[data-vms-grid="${uid}"] thead th[data-orig-col="${origIdx}"] { position: sticky !important; left: ${leftOffset}px !important; z-index: 30 !important; background-color: #cbd5e1 !important; ${shadowRule} }`
      );
      cssRules.push(
        `table[data-vms-grid="${uid}"] tbody td[data-orig-col="${origIdx}"] { position: sticky !important; left: ${leftOffset}px !important; z-index: 15 !important; background-color: #ffffff !important; ${shadowRule} }`
      );
      cssRules.push(
        `[data-theme="dark"] table[data-vms-grid="${uid}"] tbody td[data-orig-col="${origIdx}"], .dark table[data-vms-grid="${uid}"] tbody td[data-orig-col="${origIdx}"] { background-color: #111827 !important; }`
      );
      leftOffset += width;
    });

    styleEl.textContent = cssRules.join("\n");

    // 4. Sort rows inside <tbody>
    if (tbody) {
      const dataRows = Array.from(tbody.querySelectorAll("tr")).filter(
        (tr) => !tr.hasAttribute("data-grid-group-row") && tr.children.length === columns.length
      );
      if (dataRows.length > 1 && sortCol !== null) {
        dataRows.sort((a, b) => {
          const cellA = a.querySelector(`[data-orig-col="${sortCol}"]`);
          const cellB = b.querySelector(`[data-orig-col="${sortCol}"]`);
          const valA = parseCellValueForSort(cellA?.textContent || "");
          const valB = parseCellValueForSort(cellB?.textContent || "");
          let cmp = 0;
          if (valA.isNum && valB.isNum) {
            cmp = valA.num - valB.num;
          } else {
            cmp = valA.str.localeCompare(valB.str, undefined, { numeric: true });
          }
          return sortDir === "asc" ? cmp : -cmp;
        });
        dataRows.forEach((tr) => tbody.appendChild(tr));
      }

      // 5. Group rows inside <tbody>
      if (groupCol !== null && dataRows.length > 0) {
        const groups = new Map<string, HTMLTableRowElement[]>();
        dataRows.forEach((tr) => {
          const cell = tr.querySelector(`[data-orig-col="${groupCol}"]`);
          const label = (cell?.textContent || "").replace(/\s+/g, " ").trim() || "(Blank)";
          if (!groups.has(label)) groups.set(label, []);
          groups.get(label)!.push(tr as HTMLTableRowElement);
        });
        const colName = columns.find((c) => c.origIndex === groupCol)?.label || "Group";
        const visibleColCount = Math.max(1, columns.length - hidden.length);
        const frag = document.createDocumentFragment();
        groups.forEach((rows, grpLabel) => {
          const hdr = document.createElement("tr");
          hdr.setAttribute("data-grid-group-row", "1");
          hdr.className = "bg-indigo-50/90 border-y border-indigo-200";
          const td = document.createElement("td");
          td.colSpan = visibleColCount;
          td.className = "px-3 py-1.5 text-[11px] font-bold text-indigo-900 sticky left-0";
          td.textContent = `${colName}: ${grpLabel}  (${rows.length})`;
          hdr.appendChild(td);
          frag.appendChild(hdr);
          rows.forEach((r) => frag.appendChild(r));
        });
        tbody.appendChild(frag);
      }
    }
  }, [getTable, columns, order, hidden, pinned, sortCol, sortDir, groupCol, resolvedKey]);

  // Re-apply whenever state changes OR table rows re-render (e.g., pagination/search)
  useEffect(() => {
    applyGrid();
    const table = getTable();
    const tbody = table?.querySelector("tbody");
    if (!tbody) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const observer = new MutationObserver((mutations) => {
      const hasExternal = mutations.some((m) =>
        Array.from(m.addedNodes).some((n) => n instanceof Element && !n.hasAttribute("data-grid-group-row"))
      );
      if (hasExternal) {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => applyGrid(), 20);
      }
    });
    observer.observe(tbody, { childList: true });

    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
      // Remove injected group rows on cleanup so React reconciler stays clean
      tbody.querySelectorAll("tr[data-grid-group-row='1']").forEach((el) => el.remove());
    };
  }, [applyGrid, getTable]);

  // Move column in order array
  const moveColumn = (origIndex: number, dir: "up" | "down") => {
    setOrder((prev) => {
      const idx = prev.indexOf(origIndex);
      if (idx === -1) return prev;
      const target = dir === "up" ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleDropReorder = (targetOrigIndex: number) => {
    if (dragIdx === null || dragIdx === targetOrigIndex) return;
    setOrder((prev) => {
      const from = prev.indexOf(dragIdx);
      const to = prev.indexOf(targetOrigIndex);
      if (from === -1 || to === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setDragIdx(null);
  };

  const handleReset = () => {
    setOrder(columns.map((c) => c.origIndex));
    setHidden([]);
    setPinned([]);
    setSortCol(null);
    setGroupCol(null);
    if (resolvedKey) {
      try {
        localStorage.removeItem(resolvedKey);
      } catch {}
    }
  };

  const orderedColumns = order
    .map((id) => columns.find((c) => c.origIndex === id))
    .filter((c): c is GridColMeta => Boolean(c));

  const filteredDrawerCols = colSearch.trim()
    ? orderedColumns.filter((c) => c.label.toLowerCase().includes(colSearch.toLowerCase()))
    : orderedColumns;

  const activeCustomCount = hidden.length + pinned.length + (sortCol !== null ? 1 : 0) + (groupCol !== null ? 1 : 0);

  if (columns.length === 0) return null;

  return (
    <div className="flex items-center gap-1 shrink-0">
      {/* Sort Popover */}
      <div className="relative" ref={sortMenuRef}>
        <button
          type="button"
          onClick={() => setSortMenuOpen((v) => !v)}
          className={`h-5 px-1.5 inline-flex items-center gap-1 rounded border text-[10.5px] font-semibold transition cursor-pointer whitespace-nowrap ${
            sortCol !== null
              ? "bg-indigo-50 text-indigo-700 border-indigo-300"
              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
          }`}
          title="Sort Table Rows"
        >
          <ArrowUpDown className="w-3 h-3 shrink-0" />
          <span className="hidden lg:inline">Sort</span>
        </button>

        {sortMenuOpen && (
          <div className="fixed sm:absolute bottom-8 sm:bottom-6 left-2 sm:left-0 w-56 bg-white rounded-xl border border-slate-200 shadow-2xl p-2 z-[78] space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Sort By Column</span>
              {sortCol !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setSortCol(null);
                    setSortMenuOpen(false);
                  }}
                  className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setSortDir("asc")}
                className={`flex-1 py-1 rounded text-[10px] font-bold border cursor-pointer ${
                  sortDir === "asc" ? "bg-indigo-600 text-white border-indigo-600" : "bg-slate-50 text-slate-600 border-slate-200"
                }`}
              >
                Asc ↑
              </button>
              <button
                type="button"
                onClick={() => setSortDir("desc")}
                className={`flex-1 py-1 rounded text-[10px] font-bold border cursor-pointer ${
                  sortDir === "desc" ? "bg-indigo-600 text-white border-indigo-600" : "bg-slate-50 text-slate-600 border-slate-200"
                }`}
              >
                Desc ↓
              </button>
            </div>
            <div className="max-h-52 overflow-y-auto divide-y divide-slate-50">
              {orderedColumns
                .filter((c) => !hidden.includes(c.origIndex))
                .map((c) => (
                  <button
                    key={c.origIndex}
                    type="button"
                    onClick={() => {
                      setSortCol(c.origIndex);
                      setSortMenuOpen(false);
                    }}
                    className={`w-full text-left px-2 py-1 text-[11px] rounded hover:bg-indigo-50 cursor-pointer truncate ${
                      sortCol === c.origIndex ? "bg-indigo-50 text-indigo-700 font-bold" : "text-slate-700"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>

      {/* Group By Popover */}
      <div className="relative" ref={groupMenuRef}>
        <button
          type="button"
          onClick={() => setGroupMenuOpen((v) => !v)}
          className={`h-5 px-1.5 inline-flex items-center gap-1 rounded border text-[10.5px] font-semibold transition cursor-pointer whitespace-nowrap ${
            groupCol !== null
              ? "bg-amber-50 text-amber-800 border-amber-300"
              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
          }`}
          title="Group Rows By Column"
        >
          <Layers className="w-3 h-3 shrink-0" />
          <span className="hidden lg:inline">Group</span>
        </button>

        {groupMenuOpen && (
          <div className="fixed sm:absolute bottom-8 sm:bottom-6 left-2 sm:left-0 w-56 bg-white rounded-xl border border-slate-200 shadow-2xl p-2 z-[78] space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Group By Column</span>
              {groupCol !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setGroupCol(null);
                    setGroupMenuOpen(false);
                  }}
                  className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Ungroup
                </button>
              )}
            </div>
            <div className="max-h-52 overflow-y-auto divide-y divide-slate-50">
              {orderedColumns
                .filter((c) => !hidden.includes(c.origIndex))
                .map((c) => (
                  <button
                    key={c.origIndex}
                    type="button"
                    onClick={() => {
                      setGroupCol(c.origIndex);
                      setGroupMenuOpen(false);
                    }}
                    className={`w-full text-left px-2 py-1 text-[11px] rounded hover:bg-amber-50 cursor-pointer truncate ${
                      groupCol === c.origIndex ? "bg-amber-50 text-amber-800 font-bold" : "text-slate-700"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>

      {/* Customize Grid Columns Side Drawer Trigger */}
      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        className={`h-5 px-1.5 inline-flex items-center gap-1 rounded border text-[10.5px] font-semibold transition cursor-pointer whitespace-nowrap ${
          activeCustomCount > 0
            ? "bg-indigo-600 text-white border-indigo-600"
            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
        }`}
        title="Customize Grid Columns (Reorder, Pin Left, Hide/Show)"
      >
        <Columns3 className="w-3 h-3 shrink-0" />
        <span className="hidden lg:inline">Columns</span>
      </button>

      {/* Side Drawer Portal */}
      {drawerOpen &&
        mounted &&
        createPortal(
          <div
            className="fixed inset-0 !mt-0 z-[95] bg-slate-900/40 backdrop-blur-[1px] flex justify-end print:hidden"
            onClick={() => setDrawerOpen(false)}
          >
            <div
              className="bg-white w-full max-w-sm h-full shadow-2xl border-l border-slate-200 flex flex-col animate-in slide-in-from-right duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Columns3 className="w-4 h-4 text-indigo-600" />
                    Customize Grid Columns
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Drag or use arrows to reorder, pin left to freeze, or toggle visibility
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 border-b border-slate-100 shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={colSearch}
                    onChange={(e) => setColSearch(e.target.value)}
                    placeholder="Search columns..."
                    className="w-full h-8 pl-8 pr-3 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                {filteredDrawerCols.map((col) => {
                  const isHidden = hidden.includes(col.origIndex);
                  const isPinned = pinned.includes(col.origIndex);
                  const posIdx = order.indexOf(col.origIndex);

                  return (
                    <div
                      key={col.origIndex}
                      draggable
                      onDragStart={() => setDragIdx(col.origIndex)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropReorder(col.origIndex)}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs transition ${
                        dragIdx === col.origIndex
                          ? "border-indigo-500 bg-indigo-50"
                          : isHidden
                          ? "bg-slate-50 border-slate-200 opacity-60"
                          : isPinned
                          ? "bg-amber-50/50 border-amber-200"
                          : "bg-white border-slate-200 hover:border-indigo-200"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <GripVertical className="w-3.5 h-3.5 text-slate-400 cursor-grab shrink-0" />
                        <span className="font-semibold text-slate-800 truncate" title={col.label}>
                          {col.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveColumn(col.origIndex, "up")}
                          disabled={posIdx <= 0}
                          className="p-1 rounded border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Move Left / Up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveColumn(col.origIndex, "down")}
                          disabled={posIdx >= order.length - 1}
                          className="p-1 rounded border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Move Right / Down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={isHidden}
                          onClick={() =>
                            setPinned((prev) =>
                              prev.includes(col.origIndex)
                                ? prev.filter((x) => x !== col.origIndex)
                                : [...prev, col.origIndex]
                            )
                          }
                          className={`p-1 rounded border cursor-pointer disabled:opacity-30 ${
                            isPinned
                              ? "bg-amber-100 text-amber-700 border-amber-300"
                              : "border-slate-200 text-slate-400 hover:text-amber-700"
                          }`}
                          title={isPinned ? "Unpin Column" : "Pin Column Left (Freeze)"}
                        >
                          {isPinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHidden((prev) =>
                              prev.includes(col.origIndex)
                                ? prev.filter((x) => x !== col.origIndex)
                                : [...prev, col.origIndex]
                            );
                            setPinned((prev) => prev.filter((x) => x !== col.origIndex));
                          }}
                          className={`p-1 rounded border cursor-pointer ${
                            isHidden
                              ? "bg-rose-50 text-rose-600 border-rose-200"
                              : "bg-emerald-50 text-emerald-600 border-emerald-200"
                          }`}
                          title={isHidden ? "Show Column" : "Hide Column"}
                        >
                          {isHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Default
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
