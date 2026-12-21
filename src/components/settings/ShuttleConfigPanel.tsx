"use client";

import React, { useState } from "react";
import { MapPin, Plus, Save, Power, CheckCircle2, AlertCircle, Clock, Sliders } from "lucide-react";

interface ShuttleConfigPanelProps {
  initialLocations: any[];
  initialSettings: Record<string, string>;
  initialSlas: any[];
}

export function ShuttleConfigPanel({
  initialLocations = [],
  initialSettings = {},
  initialSlas = [],
}: ShuttleConfigPanelProps) {
  const [locations, setLocations] = useState<any[]>(initialLocations);
  const [slas, setSlas] = useState<any[]>(initialSlas);
  const [settings, setSettings] = useState<Record<string, string>>(initialSettings);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Add Delivery Point Form
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newTransit, setNewTransit] = useState("30");
  const [newBay, setNewBay] = useState("60");

  // Pairwise SLA Form
  const [slaFromId, setSlaFromId] = useState("");
  const [slaToId, setSlaToId] = useState("");
  const [slaMins, setSlaMins] = useState("30");

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const res = await fetch("/api/shuttle/locations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: newCode,
        name: newName,
        expectedTransitMins: Number(newTransit) || 30,
        maxBayMins: Number(newBay) || 60,
        sortOrder: locations.length + 1,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      setBanner({ type: "err", text: data.message || "Failed to add gate point" });
      return;
    }
    setLocations((prev) => [...prev, data.location]);
    setNewCode("");
    setNewName("");
    setBanner({ type: "ok", text: "Shuttle Gate Point added!" });
  };

  const handleUpdateLocation = async (loc: any) => {
    setBanner(null);
    const res = await fetch("/api/shuttle/locations", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(loc),
    });
    const data = await res.json();
    if (data.success) {
      setLocations((prev) => prev.map((x) => (x.id === loc.id ? data.location : x)));
      setBanner({ type: "ok", text: `Updated ${data.location.code}` });
    } else {
      setBanner({ type: "err", text: data.message || "Failed to update point" });
    }
  };

  const handleSavePairSla = async () => {
    if (!slaFromId || !slaToId || slaFromId === slaToId) {
      setBanner({ type: "err", text: "Select two different gate points for SLA." });
      return;
    }
    setBanner(null);
    const res = await fetch("/api/shuttle/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "SAVE_SLA",
        fromLocationId: Number(slaFromId),
        toLocationId: Number(slaToId),
        expectedMins: Number(slaMins) || 30,
      }),
    });
    const data = await res.json();
    if (data.success && data.sla) {
      setSlas((prev) => {
        const idx = prev.findIndex((x) => x.id === data.sla.id);
        if (idx >= 0) return prev.map((x) => (x.id === data.sla.id ? data.sla : x));
        return [...prev, data.sla];
      });
      setBanner({ type: "ok", text: "Pairwise Transit SLA saved!" });
    } else {
      setBanner({ type: "err", text: data.message || "Failed to save SLA" });
    }
  };

  const handleSaveSettings = async () => {
    setBanner(null);
    const res = await fetch("/api/shuttle/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "SAVE_SETTINGS", settings }),
    });
    const data = await res.json();
    if (data.success) {
      setBanner({ type: "ok", text: "Shuttle SLA thresholds saved!" });
    } else {
      setBanner({ type: "err", text: data.message || "Failed to save SLA settings" });
    }
  };

  return (
    <div className="space-y-4 overflow-y-auto flex-1 min-h-0 pr-0.5 pb-4">
      {banner && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2 border ${
            banner.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {banner.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* 1. Shuttle Gate Points */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-teal-600" />
            <div>
              <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                Shuttle Gate Points ({locations.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Manage shuttle checkpoints, default transit SLA, and maximum bay turnaround time
              </p>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleAddLocation}
          className="p-3 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-6 gap-2 items-end bg-slate-50/40"
        >
          <div>
            <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Code *</label>
            <input
              required
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder="PT-NEW"
              className="w-full h-8 text-xs border border-slate-300 rounded-lg px-2.5 bg-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Gate Point Name *</label>
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Shuttle Point — Dyeing"
              className="w-full h-8 text-xs border border-slate-300 rounded-lg px-2.5 bg-white"
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Transit SLA (m)</label>
            <input
              type="number"
              value={newTransit}
              onChange={(e) => setNewTransit(e.target.value)}
              className="w-full h-8 text-xs border border-slate-300 rounded-lg px-2.5 bg-white"
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Max Bay (m)</label>
            <input
              type="number"
              value={newBay}
              onChange={(e) => setNewBay(e.target.value)}
              className="w-full h-8 text-xs border border-slate-300 rounded-lg px-2.5 bg-white"
            />
          </div>
          <button
            type="submit"
            className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Point
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-200 border-b border-slate-300 text-[10.5px] uppercase font-bold text-slate-800">
              <tr>
                <th className="py-2 px-3 border-r border-slate-300">Code</th>
                <th className="py-2 px-3 border-r border-slate-300">Gate Point Name</th>
                <th className="py-2 px-3 border-r border-slate-300 w-32">Transit SLA (m)</th>
                <th className="py-2 px-3 border-r border-slate-300 w-32">Max Bay (m)</th>
                <th className="py-2 px-3 border-r border-slate-300 text-center w-24">Status</th>
                <th className="py-2 px-3 text-center w-32">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {locations.map((loc) => (
                <tr key={loc.id} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 font-extrabold text-indigo-700 border-r border-slate-100">
                    {loc.code}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-100">
                    <input
                      value={loc.name}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((x) => (x.id === loc.id ? { ...x, name: e.target.value } : x))
                        )
                      }
                      className="w-full h-7 border border-slate-200 rounded-md px-2 text-xs font-semibold"
                    />
                  </td>
                  <td className="py-2 px-3 border-r border-slate-100">
                    <input
                      type="number"
                      value={loc.expectedTransitMins}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((x) =>
                            x.id === loc.id ? { ...x, expectedTransitMins: Number(e.target.value) } : x
                          )
                        )
                      }
                      className="w-20 h-7 border border-slate-200 rounded-md px-2 text-xs tabular-nums"
                    />
                  </td>
                  <td className="py-2 px-3 border-r border-slate-100">
                    <input
                      type="number"
                      value={loc.maxBayMins}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((x) =>
                            x.id === loc.id ? { ...x, maxBayMins: Number(e.target.value) } : x
                          )
                        )
                      }
                      className="w-20 h-7 border border-slate-200 rounded-md px-2 text-xs tabular-nums"
                    />
                  </td>
                  <td className="py-2 px-3 text-center border-r border-slate-100">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                        loc.active === 1 ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {loc.active === 1 ? "ACTIVE" : "INACTIVE"}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-center">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleUpdateLocation(loc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold text-[11px] cursor-pointer"
                      >
                        <Save className="w-3 h-3" />
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateLocation({ ...loc, active: loc.active === 1 ? 0 : 1 })}
                        className="p-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                        title="Toggle Active"
                      >
                        <Power className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. Pairwise Transit SLA Matrix + Global Thresholds */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Pairwise Transit SLA */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-600" />
            <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
              Point-to-Point Transit SLA Matrix (Expected Minutes)
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
            <select
              value={slaFromId}
              onChange={(e) => setSlaFromId(e.target.value)}
              className="h-8 text-xs border border-slate-300 rounded-lg px-2.5 bg-white"
            >
              <option value="">-- From Point --</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} — {l.name}
                </option>
              ))}
            </select>
            <select
              value={slaToId}
              onChange={(e) => setSlaToId(e.target.value)}
              className="h-8 text-xs border border-slate-300 rounded-lg px-2.5 bg-white"
            >
              <option value="">-- To Point --</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} — {l.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={slaMins}
              onChange={(e) => setSlaMins(e.target.value)}
              placeholder="Expected mins"
              className="h-8 text-xs border border-slate-300 rounded-lg px-2.5 bg-white"
            />
            <button
              type="button"
              onClick={handleSavePairSla}
              className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              Save Pair SLA
            </button>
          </div>

          {slas.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {slas.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                >
                  <span className="font-semibold text-slate-700">
                    {s.fromLocation?.code} → {s.toLocation?.code}
                  </span>
                  <span className="font-extrabold text-indigo-700 tabular-nums">
                    {s.expectedMins} mins
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Global Shuttle SLA Settings */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
              Global Shuttle Thresholds
            </h3>
          </div>
          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Default Road Transit Delay Threshold (Mins)
              </label>
              <input
                type="number"
                value={settings.default_transit_threshold_mins || "45"}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, default_transit_threshold_mins: e.target.value }))
                }
                className="w-full h-8 text-xs border border-slate-300 rounded-lg px-2.5"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Default Bay Turnaround Threshold (Mins)
              </label>
              <input
                type="number"
                value={settings.default_bay_threshold_mins || "60"}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, default_bay_threshold_mins: e.target.value }))
                }
                className="w-full h-8 text-xs border border-slate-300 rounded-lg px-2.5"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Security 15-Min Edit Window (Mins)
              </label>
              <input
                type="number"
                value={settings.edit_window_mins || "15"}
                onChange={(e) => setSettings((s) => ({ ...s, edit_window_mins: e.target.value }))}
                className="w-full h-8 text-xs border border-slate-300 rounded-lg px-2.5"
              />
            </div>
            <button
              type="button"
              onClick={handleSaveSettings}
              className="w-full h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              Save Shuttle SLA Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
