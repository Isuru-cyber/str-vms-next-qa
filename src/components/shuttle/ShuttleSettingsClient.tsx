"use client";

import React, { useState } from "react";
import {
  MapPin,
  Users,
  Database,
  Plus,
  Save,
  Download,
  CheckCircle2,
  AlertCircle,
  Power,
} from "lucide-react";

interface ShuttleSettingsClientProps {
  initialLocations: any[];
  initialSettings: Record<string, string>;
  initialUsers: any[];
  initialSlas?: any[];
}

export function ShuttleSettingsClient({
  initialLocations,
  initialSettings,
  initialUsers,
  initialSlas = [],
}: ShuttleSettingsClientProps) {
  const [tab, setTab] = useState<"points" | "users" | "backups">("points");
  const [locations, setLocations] = useState<any[]>(initialLocations);
  const [users, setUsers] = useState<any[]>(initialUsers);
  const [slas, setSlas] = useState<any[]>(initialSlas);
  const [settings, setSettings] = useState<Record<string, string>>(initialSettings);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Pairwise SLA Form
  const [slaFromId, setSlaFromId] = useState("");
  const [slaToId, setSlaToId] = useState("");
  const [slaMins, setSlaMins] = useState("30");

  // New Point Form
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newTransit, setNewTransit] = useState("30");
  const [newBay, setNewBay] = useState("60");

  // New Security User Form
  const [uName, setUName] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uPass, setUPass] = useState("");
  const [uPlantId, setUPlantId] = useState("");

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
      setBanner({ type: "err", text: data.message || "Failed to add point" });
      return;
    }
    setLocations((prev) => [...prev, data.location]);
    setNewCode("");
    setNewName("");
    setBanner({ type: "ok", text: "Delivery point added!" });
  };

  const handleUpdateLocation = async (loc: any) => {
    const res = await fetch("/api/shuttle/locations", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(loc),
    });
    const data = await res.json();
    if (data.success) {
      setLocations((prev) => prev.map((x) => (x.id === loc.id ? data.location : x)));
      setBanner({ type: "ok", text: `Updated ${data.location.code}` });
    }
  };

  const handleSaveSettings = async () => {
    const res = await fetch("/api/shuttle/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "SAVE_SETTINGS", settings }),
    });
    const data = await res.json();
    if (data.success) setBanner({ type: "ok", text: "SLA settings saved!" });
  };

  const handleCreateSecurityUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const res = await fetch("/api/shuttle/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_USER",
        name: uName,
        email: uEmail,
        password: uPass,
        shuttleLocationId: uPlantId || null,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      setBanner({ type: "err", text: data.message || "Failed to create user" });
      return;
    }
    setUsers((prev) => [...prev, data.user]);
    setUName("");
    setUEmail("");
    setUPass("");
    setBanner({ type: "ok", text: "Security Gate user created!" });
  };

  const handleToggleUser = async (userId: number) => {
    const res = await fetch("/api/shuttle/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "TOGGLE_USER", userId }),
    });
    const data = await res.json();
    if (data.success) {
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, active: data.active } : u)));
    }
  };

  return (
    <div className="w-full space-y-4 pb-8">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <h1 className="text-lg font-extrabold text-slate-900">
          Shuttle Operation — Settings, Delivery Points, Users & Backups
        </h1>
        <p className="text-xs text-slate-500">
          Standalone configuration for the Shuttle Operation module
        </p>
      </div>

      {banner && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2 border ${
            banner.type === "ok"
              ? "bg-emerald-50 border-emerald-300 text-emerald-800"
              : "bg-red-50 border-red-300 text-red-800"
          }`}
        >
          {banner.type === "ok" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {banner.text}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 bg-white p-1.5 rounded-xl border border-slate-200 w-fit">
        <button
          type="button"
          onClick={() => setTab("points")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold ${
            tab === "points" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <MapPin className="w-4 h-4" />
          Delivery Points ({locations.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("users")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold ${
            tab === "users" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Users className="w-4 h-4" />
          User Control & SLA ({users.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("backups")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold ${
            tab === "backups" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Database className="w-4 h-4" />
          Shuttle Backups
        </button>
      </div>

      {/* TAB 1: DELIVERY POINTS */}
      {tab === "points" && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddLocation}
            className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2 items-end"
          >
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Code *</label>
              <input
                required
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="PT-NEW"
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Delivery Point Name *</label>
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Shuttle Point 6 — Dyeing"
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Transit SLA (m)</label>
              <input
                type="number"
                value={newTransit}
                onChange={(e) => setNewTransit(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" />
              Add Point
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-100 text-[10px] uppercase font-bold text-slate-600">
                <tr>
                  <th className="p-3">Code</th>
                  <th className="p-3">Point Name</th>
                  <th className="p-3">Transit SLA (mins)</th>
                  <th className="p-3">Max Bay (mins)</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {locations.map((loc) => (
                  <tr key={loc.id}>
                    <td className="p-3 font-extrabold text-indigo-700">{loc.code}</td>
                    <td className="p-3">
                      <input
                        value={loc.name}
                        onChange={(e) =>
                          setLocations((prev) =>
                            prev.map((x) => (x.id === loc.id ? { ...x, name: e.target.value } : x))
                          )
                        }
                        className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                      />
                    </td>
                    <td className="p-3">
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
                        className="w-20 border border-slate-200 rounded-lg px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="p-3">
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
                        className="w-20 border border-slate-200 rounded-lg px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          loc.active === 1 ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {loc.active === 1 ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td className="p-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleUpdateLocation(loc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateLocation({ ...loc, active: loc.active === 1 ? 0 : 1 })}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                        title="Toggle Active"
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Point-to-Point Transit SLA Matrix */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">
              Point-to-Point Transit SLA Matrix (Expected Minutes)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
              <select
                value={slaFromId}
                onChange={(e) => setSlaFromId(e.target.value)}
                className="text-xs border border-slate-300 rounded-lg px-3 py-2"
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
                className="text-xs border border-slate-300 rounded-lg px-3 py-2"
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
                placeholder="Expected Mins"
                className="text-xs border border-slate-300 rounded-lg px-3 py-2"
              />
              <button
                type="button"
                onClick={async () => {
                  setBanner(null);
                  const res = await fetch("/api/shuttle/settings", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "SAVE_TRANSIT_SLA",
                      fromLocationId: slaFromId,
                      toLocationId: slaToId,
                      expectedMins: slaMins,
                    }),
                  });
                  const data = await res.json();
                  if (!res.ok || !data.success) {
                    setBanner({ type: "err", text: data.message || "Failed to save SLA" });
                    return;
                  }
                  setSlas((prev) => {
                    const filtered = prev.filter(
                      (x) => !(x.fromLocationId === data.sla.fromLocationId && x.toLocationId === data.sla.toLocationId)
                    );
                    return [...filtered, data.sla];
                  });
                  setBanner({ type: "ok", text: "Point-to-Point Transit SLA saved!" });
                }}
                className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                Save Transit SLA
              </button>
            </div>

            {slas.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {slas.map((s) => (
                  <span
                    key={`${s.fromLocationId}-${s.toLocationId}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-800"
                  >
                    {s.fromLocation?.code} → {s.toLocation?.code}: {s.expectedMins}m
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: USER CONTROL & SLA */}
      {tab === "users" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900">Create Security Gate Login</h3>
            <form onSubmit={handleCreateSecurityUser} className="space-y-3">
              <input
                required
                value={uName}
                onChange={(e) => setUName(e.target.value)}
                placeholder="Security Point Name (e.g. Gate STR1 Security)"
                className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2.5"
              />
              <input
                required
                type="email"
                value={uEmail}
                onChange={(e) => setUEmail(e.target.value)}
                placeholder="Login Email (e.g. sec.str1@str.lk)"
                className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2.5"
              />
              <input
                required
                type="password"
                value={uPass}
                onChange={(e) => setUPass(e.target.value)}
                placeholder="Password"
                className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2.5"
              />
              <select
                value={uPlantId}
                onChange={(e) => setUPlantId(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2.5"
              >
                <option value="">-- Lock to Shuttle Point (Optional) --</option>
                {locations.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.code})
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="w-full h-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                Create Security Gate User
              </button>
            </form>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <h4 className="text-xs font-bold text-slate-600">Shuttle Users</h4>
              {users.map((u) => (
                <div key={u.id} className="flex items-center justify-between text-xs bg-slate-50 p-2.5 rounded-xl">
                  <div>
                    <div className="font-bold text-slate-900">{u.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {u.email} • {u.role?.code}{u.shuttleLocation ? ` • Locked: ${u.shuttleLocation.code}` : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleUser(u.id)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                      u.active === 1 ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {u.active === 1 ? "ACTIVE" : "DISABLED"}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 h-fit">
            <h3 className="text-sm font-extrabold text-slate-900">Global Shuttle SLA Thresholds</h3>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Default Road Transit Delay Threshold (Minutes)
              </label>
              <input
                type="number"
                value={settings.default_transit_threshold_mins || "45"}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, default_transit_threshold_mins: e.target.value }))
                }
                className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2.5"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Default Bay Turnaround Delay Threshold (Minutes)
              </label>
              <input
                type="number"
                value={settings.default_bay_threshold_mins || "60"}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, default_bay_threshold_mins: e.target.value }))
                }
                className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2.5"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Security Edit Window (Minutes)
              </label>
              <input
                type="number"
                value={settings.edit_window_mins || "15"}
                onChange={(e) => setSettings((s) => ({ ...s, edit_window_mins: e.target.value }))}
                className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2.5"
              />
            </div>
            <button
              type="button"
              onClick={handleSaveSettings}
              className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              Save Shuttle SLA Settings
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: STANDALONE SHUTTLE BACKUPS */}
      {tab === "backups" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 max-w-xl">
          <h3 className="text-sm font-extrabold text-slate-900">
            Standalone Shuttle Module Backups
          </h3>
          <p className="text-xs text-slate-500">
            Download an isolated backup containing only Shuttle Delivery Points, Gate Visit Logs, Audit Trail, and Shuttle Settings.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href="/api/shuttle/backup?format=xlsx"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              <Download className="w-4 h-4" />
              Download Excel Backup (.xlsx)
            </a>
            <a
              href="/api/shuttle/backup?format=json"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
            >
              <Download className="w-4 h-4" />
              Download JSON Backup (.json)
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
