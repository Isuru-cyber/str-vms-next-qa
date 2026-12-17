"use client";

import React, { useState } from "react";
import { Calendar, Clock, ChevronLeft, ChevronRight, Check, X } from "lucide-react";

interface LargeDateTimePickerProps {
  value: Date | null;
  onChange: (date: Date) => void;
  onClose?: () => void;
  lang?: "si" | "en";
  label?: string;
}

const MONTHS_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTHS_SI = [
  "ජනවාරි", "පෙබරවාරි", "මාර්තු", "අප්‍රේල්", "මැයි", "ජූනි",
  "ජූලි", "අගෝස්තු", "සැප්තැම්බර්", "ඔක්තෝබර්", "නොවැම්බර්", "දෙසැම්බර්",
];

export function LargeDateTimePicker({
  value,
  onChange,
  onClose,
  lang = "si",
  label,
}: LargeDateTimePickerProps) {
  const initial = value && !isNaN(value.getTime()) ? value : new Date();
  const [selectedDate, setSelectedDate] = useState<Date>(new Date(initial));
  const [viewYear, setViewYear] = useState(initial.getFullYear());
  const [viewMonth, setViewMonth] = useState(initial.getMonth());

  const hours24 = selectedDate.getHours();
  const minutes = selectedDate.getMinutes();

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay(); // 0 = Sun

  const setDay = (day: number) => {
    const next = new Date(selectedDate);
    next.setFullYear(viewYear, viewMonth, day);
    setSelectedDate(next);
  };

  const setHour = (h: number) => {
    const next = new Date(selectedDate);
    next.setHours((h + 24) % 24);
    setSelectedDate(next);
  };

  const setMinute = (m: number) => {
    const next = new Date(selectedDate);
    next.setMinutes((m + 60) % 60);
    setSelectedDate(next);
  };

  const handleUseNow = () => {
    const now = new Date();
    setSelectedDate(now);
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const monthNames = lang === "si" ? MONTHS_SI : MONTHS_EN;

  return (
    <div className="bg-white rounded-2xl border-2 border-indigo-200 shadow-2xl p-4 space-y-4 w-full max-w-md mx-auto">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Calendar className="w-5 h-5 text-indigo-600" />
          <span className="text-sm font-bold text-slate-900">
            {label || (lang === "si" ? "දිනය සහ වේලාව තෝරන්න" : "Select Date & Time")}
          </span>
        </div>
        <button
          type="button"
          onClick={handleUseNow}
          className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold hover:bg-emerald-200 active:scale-95 transition-all"
        >
          {lang === "si" ? "දැන් වෙලාව (Now)" : "Use Now"}
        </button>
      </div>

      {/* Large Calendar Header */}
      <div className="flex items-center justify-between bg-slate-50 rounded-xl p-2">
        <button
          type="button"
          onClick={prevMonth}
          className="p-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 active:scale-95"
        >
          <ChevronLeft className="w-5 h-5 text-slate-700" />
        </button>
        <div className="text-base font-extrabold text-slate-800">
          {monthNames[viewMonth]} {viewYear}
        </div>
        <button
          type="button"
          onClick={nextMonth}
          className="p-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 active:scale-95"
        >
          <ChevronRight className="w-5 h-5 text-slate-700" />
        </button>
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
          <div key={d} className="text-[11px] font-bold text-slate-400 py-1">
            {d}
          </div>
        ))}
        {Array.from({ length: firstDayOfWeek }).map((_, i) => (
          <div key={`empty-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }).map((_, idx) => {
          const day = idx + 1;
          const isSelected =
            selectedDate.getFullYear() === viewYear &&
            selectedDate.getMonth() === viewMonth &&
            selectedDate.getDate() === day;
          return (
            <button
              key={day}
              type="button"
              onClick={() => setDay(day)}
              className={`h-11 rounded-xl text-sm font-bold transition-all active:scale-95 ${
                isSelected
                  ? "bg-indigo-600 text-white shadow-md"
                  : "bg-slate-50 text-slate-800 hover:bg-indigo-50"
              }`}
            >
              {day}
            </button>
          );
        })}
      </div>

      {/* Large Time Controls */}
      <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 space-y-3">
        <div className="flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
          <Clock className="w-4 h-4 text-indigo-600" />
          <span>{lang === "si" ? "වේලාව (පැය : මිනිත්තු)" : "Time (Hours : Minutes)"}</span>
        </div>

        <div className="flex items-center justify-center gap-4">
          {/* Hour */}
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={() => setHour(hours24 + 1)}
              className="w-16 h-10 rounded-xl bg-white border border-slate-300 font-bold text-lg text-slate-700 hover:bg-indigo-50 active:scale-95"
            >
              +
            </button>
            <div className="w-16 h-14 rounded-xl bg-indigo-600 text-white flex items-center justify-center text-2xl font-extrabold shadow-inner">
              {String(hours24).padStart(2, "0")}
            </div>
            <button
              type="button"
              onClick={() => setHour(hours24 - 1)}
              className="w-16 h-10 rounded-xl bg-white border border-slate-300 font-bold text-lg text-slate-700 hover:bg-indigo-50 active:scale-95"
            >
              −
            </button>
          </div>

          <span className="text-3xl font-extrabold text-slate-400">:</span>

          {/* Minute */}
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={() => setMinute(minutes + 1)}
              className="w-16 h-10 rounded-xl bg-white border border-slate-300 font-bold text-lg text-slate-700 hover:bg-indigo-50 active:scale-95"
            >
              +
            </button>
            <div className="w-16 h-14 rounded-xl bg-indigo-600 text-white flex items-center justify-center text-2xl font-extrabold shadow-inner">
              {String(minutes).padStart(2, "0")}
            </div>
            <button
              type="button"
              onClick={() => setMinute(minutes - 1)}
              className="w-16 h-10 rounded-xl bg-white border border-slate-300 font-bold text-lg text-slate-700 hover:bg-indigo-50 active:scale-95"
            >
              −
            </button>
          </div>
        </div>

        {/* Quick 15-min presets */}
        <div className="flex items-center justify-center gap-1.5 pt-1">
          {[0, 15, 30, 45].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMinute(m)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                minutes === m
                  ? "bg-indigo-600 text-white"
                  : "bg-white border border-slate-200 text-slate-600"
              }`}
            >
              :{String(m).padStart(2, "0")}
            </button>
          ))}
        </div>
      </div>

      {/* Confirm / Cancel */}
      <div className="flex items-center gap-2 pt-1">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-12 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold text-sm flex items-center justify-center gap-1.5 hover:bg-slate-50"
          >
            <X className="w-4 h-4" />
            {lang === "si" ? "අවලංගු කරන්න" : "Cancel"}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            onChange(selectedDate);
            if (onClose) onClose();
          }}
          className="flex-1 h-12 rounded-xl bg-indigo-600 text-white font-bold text-sm flex items-center justify-center gap-1.5 hover:bg-indigo-700 shadow-md"
        >
          <Check className="w-4 h-4" />
          {lang === "si" ? "තහවුරු කරන්න" : "Confirm"}
        </button>
      </div>
    </div>
  );
}
